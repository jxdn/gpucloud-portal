// Streaming chat completions for the Try it box (spec 09 §11.2, doc 10 §13).
// The request goes to the hub's inference proxy on the portal's own origin
// with the session cookie; the browser adds Origin to the POST, which the
// hub's CSRF check requires (doc 10 §6). No token is ever involved.
import { createSSEParser } from "./sse.ts";

export type ChatRole = "system" | "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/** ChatError is a failed chat request: an HTTP error or an error event in the stream. */
export class ChatError extends Error {
  /** HTTP status, or 0 for an error reported inside the stream. */
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "ChatError";
    this.status = status;
    this.code = code;
  }
}

/** ChunkResult is what one SSE data payload means for the chat. */
export type ChunkResult =
  | { kind: "done" }
  | { kind: "delta"; content: string; finishReason?: string }
  | { kind: "error"; message: string; code?: string }
  | { kind: "ignore" };

/**
 * parseChunk reads one `data:` payload of an OpenAI-style stream: the
 * `[DONE]` marker, a chunk with `choices[0].delta.content`, or an error
 * object some servers send mid-stream. Anything else (a usage-only chunk,
 * a role-only first chunk, unparsable text) is ignored.
 */
export function parseChunk(data: string): ChunkResult {
  if (data.trim() === "[DONE]") {
    return { kind: "done" };
  }
  let v: unknown;
  try {
    v = JSON.parse(data);
  } catch {
    return { kind: "ignore" };
  }
  if (!isObject(v)) {
    return { kind: "ignore" };
  }
  const err = errorFromBody(v);
  if (err) {
    return { kind: "error", ...err };
  }
  const choices = v.choices;
  if (!Array.isArray(choices) || choices.length === 0 || !isObject(choices[0])) {
    return { kind: "ignore" };
  }
  const choice = choices[0];
  const delta = isObject(choice.delta) ? choice.delta : undefined;
  const content = typeof delta?.content === "string" ? delta.content : "";
  const finishReason = typeof choice.finish_reason === "string" ? choice.finish_reason : undefined;
  if (content === "" && finishReason === undefined) {
    return { kind: "ignore" };
  }
  return finishReason === undefined ? { kind: "delta", content } : { kind: "delta", content, finishReason };
}

/**
 * errorFromBody understands both error shapes the path can return: the
 * OpenAI format (`{"error":{"message","code"}}`, from /ep auth and model
 * servers) and the hub's APIError (`{"error":"...","code":"..."}`, e.g.
 * endpoint_not_ready).
 */
export function errorFromBody(v: unknown): { message: string; code?: string } | undefined {
  if (!isObject(v) || !("error" in v)) {
    return undefined;
  }
  const e = v.error;
  if (typeof e === "string" && e !== "") {
    return typeof v.code === "string" && v.code !== "" ? { message: e, code: v.code } : { message: e };
  }
  if (isObject(e) && typeof e.message === "string" && e.message !== "") {
    return typeof e.code === "string" && e.code !== "" ? { message: e.message, code: e.code } : { message: e.message };
  }
  return undefined;
}

export interface StreamChatOptions {
  /** Same-origin path of the endpoint's chat completions, e.g. /ep/ep-x/v1/chat/completions. */
  path: string;
  /** The served model name, which is the endpoint's name (spec 09 §8.1). */
  model: string;
  messages: ChatMessage[];
  signal?: AbortSignal;
  /** onToken gets each piece of content as it arrives. */
  onToken: (text: string) => void;
  /** For tests; defaults to the global fetch. */
  fetchFn?: typeof fetch;
}

export interface StreamChatResult {
  /** True if the stream ended with `data: [DONE]`. */
  done: boolean;
  finishReason?: string;
}

/**
 * streamChat POSTs a streaming chat completion and calls onToken for every
 * delta. It resolves when the stream ends and rejects with ChatError on an
 * HTTP or in-stream error, or with the AbortError when `signal` aborts.
 */
export async function streamChat(opts: StreamChatOptions): Promise<StreamChatResult> {
  if (!opts.path.startsWith("/") || opts.path.startsWith("//")) {
    throw new Error(`streamChat: path must be a same-origin absolute path, got ${opts.path}`);
  }
  const fetchFn = opts.fetchFn ?? fetch;
  const res = await fetchFn(opts.path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify({ model: opts.model, messages: opts.messages, stream: true }),
    credentials: "same-origin",
    signal: opts.signal,
  });

  if (!res.ok) {
    throw await httpError(res);
  }
  if (!res.body) {
    throw new ChatError(res.status, "The response has no body.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const parser = createSSEParser();
  const result: StreamChatResult = { done: false };

  // handle returns true once [DONE] arrives.
  const handle = (events: { data: string }[]): boolean => {
    for (const ev of events) {
      const c = parseChunk(ev.data);
      switch (c.kind) {
        case "done":
          result.done = true;
          return true;
        case "error":
          throw new ChatError(0, c.message, c.code);
        case "delta":
          if (c.content !== "") {
            opts.onToken(c.content);
          }
          if (c.finishReason !== undefined) {
            result.finishReason = c.finishReason;
          }
          break;
      }
    }
    return false;
  };

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        handle(parser.push(decoder.decode()));
        handle(parser.end());
        return result;
      }
      if (handle(parser.push(decoder.decode(value, { stream: true })))) {
        return result;
      }
    }
  } finally {
    // Stop reading after [DONE] or an error; a no-op once the stream ended.
    reader.cancel().catch(() => {});
  }
}

async function httpError(res: Response): Promise<ChatError> {
  let text = "";
  try {
    text = await res.text();
  } catch {
    // body unreadable: fall through to the status line
  }
  try {
    const err = errorFromBody(JSON.parse(text));
    if (err) {
      return new ChatError(res.status, err.message, err.code);
    }
  } catch {
    // not JSON
  }
  return new ChatError(res.status, `HTTP ${res.status} ${res.statusText}`.trim());
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
