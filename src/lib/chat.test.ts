import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ChatError, errorFromBody, parseChunk, streamChat } from "./chat.ts";

const enc = new TextEncoder();

// sseResponse serves the given byte chunks as a streaming response body.
function sseResponse(chunks: (string | Uint8Array)[], init: ResponseInit = {}): Response {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const ch of chunks) {
        c.enqueue(typeof ch === "string" ? enc.encode(ch) : ch);
      }
      c.close();
    },
  });
  return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" }, ...init });
}

const chunk = (content: string, finish: string | null = null) =>
  `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: finish }] })}\n\n`;

describe("parseChunk", () => {
  it("recognises [DONE]", () => {
    assert.deepEqual(parseChunk("[DONE]"), { kind: "done" });
  });
  it("reads the delta content and finish reason", () => {
    assert.deepEqual(parseChunk('{"choices":[{"delta":{"content":"Hi"}}]}'), { kind: "delta", content: "Hi" });
    assert.deepEqual(parseChunk('{"choices":[{"delta":{},"finish_reason":"stop"}]}'), {
      kind: "delta",
      content: "",
      finishReason: "stop",
    });
  });
  it("ignores role-only, usage-only and unparsable chunks", () => {
    assert.deepEqual(parseChunk('{"choices":[{"delta":{"role":"assistant"}}]}'), { kind: "ignore" });
    assert.deepEqual(parseChunk('{"choices":[],"usage":{"total_tokens":3}}'), { kind: "ignore" });
    assert.deepEqual(parseChunk("not json"), { kind: "ignore" });
    assert.deepEqual(parseChunk("[1,2]"), { kind: "ignore" });
  });
  it("reports an error object in the stream", () => {
    assert.deepEqual(parseChunk('{"error":{"message":"out of memory","code":"oom"}}'), {
      kind: "error",
      message: "out of memory",
      code: "oom",
    });
  });
});

describe("errorFromBody", () => {
  it("reads the OpenAI error format", () => {
    assert.deepEqual(
      errorFromBody({ error: { message: "bad key", type: "invalid_request_error", code: "invalid_api_key" } }),
      { message: "bad key", code: "invalid_api_key" },
    );
  });
  it("reads the hub's APIError", () => {
    assert.deepEqual(errorFromBody({ error: "endpoint is Deploying", code: "endpoint_not_ready" }), {
      message: "endpoint is Deploying",
      code: "endpoint_not_ready",
    });
    assert.deepEqual(errorFromBody({ error: "plain" }), { message: "plain" });
  });
  it("returns undefined for anything else", () => {
    assert.equal(errorFromBody({ choices: [] }), undefined);
    assert.equal(errorFromBody({ error: "" }), undefined);
    assert.equal(errorFromBody(null), undefined);
  });
});

describe("streamChat", () => {
  it("POSTs a streaming request on the same origin and yields tokens as they arrive", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const tokens: string[] = [];
    const res = await streamChat({
      path: "/ep/ep-1/v1/chat/completions",
      model: "qwen-small",
      messages: [{ role: "user", content: "Hello" }],
      onToken: (t) => tokens.push(t),
      fetchFn: async (url, init) => {
        seen = { url: String(url), init: init ?? {} };
        const s = chunk("Hel") + chunk("lo") + chunk("!", "stop") + "data: [DONE]\n\n";
        // Split mid-line and mid-event to exercise the parser.
        return sseResponse([s.slice(0, 10), s.slice(10, 47), s.slice(47)]);
      },
    });
    assert.deepEqual(tokens, ["Hel", "lo", "!"]);
    assert.deepEqual(res, { done: true, finishReason: "stop" });
    assert.ok(seen);
    assert.equal(seen.url, "/ep/ep-1/v1/chat/completions");
    assert.equal(seen.init.method, "POST");
    assert.equal(seen.init.credentials, "same-origin");
    assert.deepEqual(JSON.parse(String(seen.init.body)), {
      model: "qwen-small",
      messages: [{ role: "user", content: "Hello" }],
      stream: true,
    });
    const headers = seen.init.headers as Record<string, string>;
    assert.equal(headers.Authorization, undefined);
  });

  it("decodes multi-byte characters split across chunks", async () => {
    const bytes = enc.encode(chunk("héllo ✓"));
    const split = bytes.indexOf(0xc3) + 1; // inside "é"
    const tokens: string[] = [];
    await streamChat({
      path: "/ep/x/v1/chat/completions",
      model: "m",
      messages: [],
      onToken: (t) => tokens.push(t),
      fetchFn: async () => sseResponse([bytes.slice(0, split), bytes.slice(split)]),
    });
    assert.deepEqual(tokens, ["héllo ✓"]);
  });

  it("stops at [DONE] and ignores anything after it", async () => {
    const tokens: string[] = [];
    const res = await streamChat({
      path: "/ep/x/v1/chat/completions",
      model: "m",
      messages: [],
      onToken: (t) => tokens.push(t),
      fetchFn: async () => sseResponse([chunk("a") + "data: [DONE]\n\n" + chunk("late")]),
    });
    assert.deepEqual(tokens, ["a"]);
    assert.equal(res.done, true);
  });

  it("resolves without done when the stream just ends", async () => {
    const res = await streamChat({
      path: "/ep/x/v1/chat/completions",
      model: "m",
      messages: [],
      onToken: () => {},
      fetchFn: async () => sseResponse([chunk("a").trimEnd()]),
    });
    assert.equal(res.done, false);
  });

  it("throws ChatError with the server's message on an HTTP error", async () => {
    await assert.rejects(
      streamChat({
        path: "/ep/x/v1/chat/completions",
        model: "m",
        messages: [],
        onToken: () => {},
        fetchFn: async () =>
          new Response(JSON.stringify({ error: "endpoint is Deploying", code: "endpoint_not_ready" }), { status: 503 }),
      }),
      (err: unknown) =>
        err instanceof ChatError && err.status === 503 && err.code === "endpoint_not_ready" && err.message === "endpoint is Deploying",
    );
  });

  it("falls back to the status line for a non-JSON error", async () => {
    await assert.rejects(
      streamChat({
        path: "/ep/x/v1/chat/completions",
        model: "m",
        messages: [],
        onToken: () => {},
        fetchFn: async () => new Response("<html>bad gateway</html>", { status: 502, statusText: "Bad Gateway" }),
      }),
      (err: unknown) => err instanceof ChatError && err.message === "HTTP 502 Bad Gateway",
    );
  });

  it("throws on an error event inside the stream", async () => {
    const tokens: string[] = [];
    await assert.rejects(
      streamChat({
        path: "/ep/x/v1/chat/completions",
        model: "m",
        messages: [],
        onToken: (t) => tokens.push(t),
        fetchFn: async () => sseResponse([chunk("a") + 'data: {"error":{"message":"boom"}}\n\n']),
      }),
      (err: unknown) => err instanceof ChatError && err.status === 0 && err.message === "boom",
    );
    assert.deepEqual(tokens, ["a"]);
  });

  it("rejects with AbortError when stopped mid-stream", async () => {
    const ctrl = new AbortController();
    const tokens: string[] = [];
    const p = streamChat({
      path: "/ep/x/v1/chat/completions",
      model: "m",
      messages: [],
      signal: ctrl.signal,
      onToken: (t) => {
        tokens.push(t);
        ctrl.abort();
      },
      fetchFn: async (_url, init) => {
        const signal = init?.signal;
        const body = new ReadableStream<Uint8Array>({
          start(c) {
            c.enqueue(enc.encode(chunk("first")));
            // Like fetch: aborting errors the body stream.
            signal?.addEventListener("abort", () => c.error(signal.reason));
          },
        });
        return new Response(body, { status: 200 });
      },
    });
    await assert.rejects(p, (err: unknown) => err instanceof Error && err.name === "AbortError");
    assert.deepEqual(tokens, ["first"]);
  });

  it("refuses a URL that is not a same-origin path", async () => {
    await assert.rejects(
      streamChat({ path: "https://evil.example/x", model: "m", messages: [], onToken: () => {} }),
      /same-origin/,
    );
  });
});
