import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { curlExample, pyStr, pythonExample, shQuote } from "./examples.ts";

const base = { baseUrl: "https://hub.example.test/ep/ep-7hd2kq9wzn/v1", model: "qwen-small" };

describe("shQuote", () => {
  it("single-quotes and escapes single quotes", () => {
    assert.equal(shQuote("plain"), "'plain'");
    assert.equal(shQuote("it's $HOME"), `'it'\\''s $HOME'`);
  });
});

describe("pyStr", () => {
  it("escapes quotes, backslashes and newlines", () => {
    assert.equal(pyStr('a"b\\c\nd'), '"a\\"b\\\\c\\nd"');
  });
});

describe("curlExample", () => {
  it("posts to chat/completions with the token from $HUB_TOKEN", () => {
    const s = curlExample(base);
    assert.equal(
      s,
      [
        "curl 'https://hub.example.test/ep/ep-7hd2kq9wzn/v1/chat/completions' \\",
        '  -H "Authorization: Bearer $HUB_TOKEN" \\',
        "  -H 'Content-Type: application/json' \\",
        `  -d '{"model":"qwen-small","messages":[{"role":"user","content":"Hello! What can you do?"}]}'`,
      ].join("\n"),
    );
    assert.doesNotMatch(s, /hub_pat_/);
  });

  it("adds --cacert when the hub uses a private CA", () => {
    assert.match(curlExample({ ...base, caFile: "gpucloud-ca.pem" }), /^curl --cacert 'gpucloud-ca\.pem' 'https:/);
  });

  it("quotes a prompt with a single quote safely", () => {
    assert.match(curlExample({ ...base, prompt: "what's up" }), /"content":"what'\\''s up"/);
  });

  it("does not double the slash for a base URL ending in /", () => {
    assert.match(curlExample({ ...base, baseUrl: base.baseUrl + "/" }), /\/v1\/chat\/completions'/);
  });
});

describe("pythonExample", () => {
  it("uses the openai SDK with base_url, the endpoint name and $HUB_TOKEN", () => {
    const s = pythonExample(base);
    assert.match(s, /^# pip install openai\nimport os\n\nfrom openai import OpenAI\n/);
    assert.match(s, /base_url="https:\/\/hub\.example\.test\/ep\/ep-7hd2kq9wzn\/v1",/);
    assert.match(s, /api_key=os\.environ\["HUB_TOKEN"\],/);
    assert.match(s, /model="qwen-small",/);
    assert.match(s, /stream=True,/);
    assert.doesNotMatch(s, /http_client|verify/);
    assert.doesNotMatch(s, /hub_pat_/);
  });

  it("trusts the private CA through an httpx client", () => {
    const s = pythonExample({ ...base, caFile: "gpucloud-ca.pem" });
    assert.match(s, /from openai import DefaultHttpxClient, OpenAI/);
    assert.match(s, /http_client=DefaultHttpxClient\(verify="gpucloud-ca\.pem"\),/);
  });
});
