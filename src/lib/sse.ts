// A small Server-Sent Events parser (WHATWG HTML §9.2 "event stream
// interpretation"), fed with already-decoded text in arbitrary chunks. Used by
// Try it to read token streams from POST {url}/chat/completions, which
// EventSource can't do (it only sends GET, without a body).

/** SSEEvent is one dispatched event. `event` defaults to "message". */
export interface SSEEvent {
  event: string;
  data: string;
  id?: string;
}

export interface SSEParser {
  /** push parses the next chunk of text and returns every event it completed. */
  push(chunk: string): SSEEvent[];
  /**
   * end is called when the stream closes. The spec drops an event that has no
   * closing blank line; a missing final newline is common enough in model
   * servers that end() dispatches it instead.
   */
  end(): SSEEvent[];
}

export function createSSEParser(): SSEParser {
  let buf = "";
  let data: string[] = [];
  let event = "";
  let id: string | undefined;
  let lastId: string | undefined;

  function dispatch(out: SSEEvent[]) {
    if (id !== undefined) {
      lastId = id;
    }
    if (data.length > 0) {
      const ev: SSEEvent = { event: event || "message", data: data.join("\n") };
      if (lastId !== undefined) {
        ev.id = lastId;
      }
      out.push(ev);
    }
    data = [];
    event = "";
    id = undefined;
  }

  function line(l: string, out: SSEEvent[]) {
    if (l === "") {
      dispatch(out);
      return;
    }
    if (l.startsWith(":")) {
      return; // comment, e.g. a keep-alive ": ping"
    }
    const colon = l.indexOf(":");
    const field = colon < 0 ? l : l.slice(0, colon);
    let value = colon < 0 ? "" : l.slice(colon + 1);
    if (value.startsWith(" ")) {
      value = value.slice(1);
    }
    switch (field) {
      case "data":
        data.push(value);
        break;
      case "event":
        event = value;
        break;
      case "id":
        if (!value.includes("\0")) {
          id = value;
        }
        break;
      // "retry" and unknown fields don't matter for a fetch-based reader.
    }
  }

  // drain handles every complete line in buf. Lines end in "\r\n", "\n" or
  // "\r"; a "\r" at the very end of buf may be the first half of "\r\n", so it
  // waits for the next chunk unless the stream has ended.
  function drain(final: boolean): SSEEvent[] {
    const out: SSEEvent[] = [];
    let start = 0;
    for (let i = 0; i < buf.length; i++) {
      const c = buf[i];
      if (c === "\n") {
        line(buf.slice(start, i), out);
        start = i + 1;
      } else if (c === "\r") {
        if (i + 1 === buf.length && !final) {
          break;
        }
        line(buf.slice(start, i), out);
        if (buf[i + 1] === "\n") {
          i++;
        }
        start = i + 1;
      }
    }
    buf = buf.slice(start);
    return out;
  }

  return {
    push(chunk) {
      buf += chunk;
      return drain(false);
    },
    end() {
      const out = drain(true);
      if (buf !== "") {
        line(buf, out);
        buf = "";
      }
      dispatch(out);
      return out;
    },
  };
}
