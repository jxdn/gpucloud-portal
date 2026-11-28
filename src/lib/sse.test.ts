import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSSEParser, type SSEEvent } from "./sse.ts";

// feed pushes the chunks in order and collects every event, then ends the stream.
function feed(chunks: string[], end = true): SSEEvent[] {
  const p = createSSEParser();
  const out: SSEEvent[] = [];
  for (const c of chunks) {
    out.push(...p.push(c));
  }
  if (end) {
    out.push(...p.end());
  }
  return out;
}

const datas = (evs: SSEEvent[]) => evs.map((e) => e.data);

describe("createSSEParser", () => {
  it("parses data events separated by blank lines", () => {
    assert.deepEqual(feed(["data: a\n\ndata: b\n\n"]), [
      { event: "message", data: "a" },
      { event: "message", data: "b" },
    ]);
  });

  it("gives the same events however the stream is chunked", () => {
    const stream = 'data: {"x":1}\n\n: keep-alive\n\nevent: note\ndata: one\ndata: two\nid: 7\n\ndata: [DONE]\n\n';
    const whole = feed([stream]);
    assert.equal(whole.length, 3);
    for (let size = 1; size <= 7; size++) {
      const chunks: string[] = [];
      for (let i = 0; i < stream.length; i += size) {
        chunks.push(stream.slice(i, i + size));
      }
      assert.deepEqual(feed(chunks), whole, `chunk size ${size}`);
    }
  });

  it("does not dispatch before the blank line arrives", () => {
    const p = createSSEParser();
    assert.deepEqual(p.push("data: hel"), []);
    assert.deepEqual(p.push("lo\n"), []);
    assert.deepEqual(datas(p.push("\n")), ["hello"]);
  });

  it("joins multi-line data with newlines", () => {
    assert.deepEqual(datas(feed(["data: line 1\ndata: line 2\ndata:\ndata: line 4\n\n"])), ["line 1\nline 2\n\nline 4"]);
  });

  it("ignores comments, including keep-alive pings", () => {
    assert.deepEqual(datas(feed([": ping\n\n:\n\ndata: x\n: inside\n\n"])), ["x"]);
  });

  it("passes [DONE] through as data", () => {
    assert.deepEqual(datas(feed(["data: [DONE]\n\n"])), ["[DONE]"]);
  });

  it("strips only one space after the colon", () => {
    assert.deepEqual(datas(feed(["data:no-space\n\ndata:  two\n\n"])), ["no-space", " two"]);
  });

  it("accepts CRLF and CR line endings, also split across chunks", () => {
    assert.deepEqual(datas(feed(["data: a\r\n\r\ndata: b\r\rdata: c\r", "\n\r", "\n"])), ["a", "b", "c"]);
  });

  it("treats a lone CR at a chunk end as a line end once more text arrives", () => {
    const p = createSSEParser();
    assert.deepEqual(p.push("data: a\r"), []);
    assert.deepEqual(datas(p.push("\rdata: b")), ["a"]);
    assert.deepEqual(datas(p.end()), ["b"]);
  });

  it("keeps event names and the last id", () => {
    assert.deepEqual(feed(["event: error\ndata: boom\nid: 1\n\ndata: next\n\n"]), [
      { event: "error", data: "boom", id: "1" },
      { event: "message", data: "next", id: "1" },
    ]);
  });

  it("does not dispatch an event with no data", () => {
    assert.deepEqual(feed(["event: ping\n\nid: 3\n\n"]), []);
  });

  it("treats a field without a colon as an empty value", () => {
    assert.deepEqual(datas(feed(["data\n\n"])), [""]);
  });

  it("dispatches a final event that lacks the closing blank line", () => {
    assert.deepEqual(datas(feed(["data: tail"])), ["tail"]);
    assert.deepEqual(datas(feed(["data: tail\n"])), ["tail"]);
    assert.deepEqual(feed(["data: tail"], false), []);
  });
});
