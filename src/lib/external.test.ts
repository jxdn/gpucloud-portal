import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ExternalEndpoint, ExternalEndpointSummary } from "../api/types.ts";
import {
  buildExternalRequest,
  deleteWarning,
  emptyExternalForm,
  externalCreateErrors,
  externalFormErrors,
  healthBadge,
  isFullExternal,
  isMeteringUnavailable,
  meteringNotice,
  meteringOffMessage,
  upstreamHint,
  upstreamURLError,
} from "./external.ts";

const full: ExternalEndpoint = {
  id: "ext-aaaaaaaaaa",
  name: "lab-vllm",
  displayName: "Lab vLLM",
  upstreamURL: "http://10.1.2.3:8000/v1",
  model: "meta-llama/Llama-3.1-8B",
  hasAPIKey: true,
  url: "https://hub.example/ep/ext-aaaaaaaaaa/v1",
  health: "reachable",
  createdAt: "2026-12-01T00:00:00Z",
};
const summary: ExternalEndpointSummary = {
  id: full.id,
  name: full.name,
  model: full.model,
  url: full.url,
  health: "unknown",
};

describe("isFullExternal", () => {
  it("tells the admin view from the summary", () => {
    assert.equal(isFullExternal(full), true);
    assert.equal(isFullExternal(summary), false);
  });
});

describe("healthBadge", () => {
  it("labels each state", () => {
    assert.equal(healthBadge("reachable").label, "Reachable");
    assert.equal(healthBadge("unreachable").variant, "destructive");
    assert.equal(healthBadge("unknown").label, "Unknown");
    assert.equal(healthBadge("something-new").label, "Unknown");
  });
});

describe("deleteWarning", () => {
  it("names the client URL that stops working", () => {
    assert.match(deleteWarning(full), /Lab vLLM/);
    assert.match(deleteWarning(summary), /lab-vllm/);
    assert.match(deleteWarning(full), /ext-aaaaaaaaaa\/v1\) stops working/);
  });
});

describe("upstreamURLError", () => {
  it("accepts http(s) URLs, private IPs included", () => {
    assert.equal(upstreamURLError("http://10.1.2.3:8000/v1"), undefined);
    assert.equal(upstreamURLError("https://api.example.com/v1"), undefined);
  });
  it("refuses what the hub refuses by syntax", () => {
    assert.match(upstreamURLError("") ?? "", /required/);
    assert.match(upstreamURLError("ftp://x/v1") ?? "", /http or https/);
    assert.match(upstreamURLError("not a url") ?? "", /not a valid URL/);
    assert.match(upstreamURLError("http://u:p@x/v1") ?? "", /user info/);
    assert.match(upstreamURLError("http://x/v1?a=1") ?? "", /query or fragment/);
    assert.match(upstreamURLError("http://x/v1#f") ?? "", /query or fragment/);
    assert.match(upstreamURLError("http://localhost:8000/v1") ?? "", /localhost/);
    assert.match(upstreamURLError("http://api.LOCALHOST/v1") ?? "", /localhost/);
    assert.match(upstreamURLError(`http://x/${"a".repeat(2048)}`) ?? "", /too long/);
  });
});

describe("upstreamHint", () => {
  it("hints only for a valid URL without /v1", () => {
    assert.equal(upstreamHint("http://x:8000/v1"), undefined);
    assert.equal(upstreamHint("http://x:8000/v1/"), undefined);
    assert.equal(upstreamHint(""), undefined);
    assert.equal(upstreamHint("ftp://x"), undefined);
    assert.match(upstreamHint("http://x:8000") ?? "", /\/v1/);
  });
});

describe("externalFormErrors", () => {
  it("passes a good form", () => {
    assert.deepEqual(
      externalFormErrors({ name: "lab", displayName: "", upstreamURL: " http://10.0.0.1/v1 ", model: "m", apiKey: "" }),
      {},
    );
  });
  it("flags each field", () => {
    const e = externalFormErrors({
      name: "Bad_Name",
      displayName: "x".repeat(129),
      upstreamURL: "",
      model: "  ",
      apiKey: "has space",
    });
    assert.deepEqual(Object.keys(e).sort(), ["apiKey", "displayName", "model", "name", "upstreamURL"]);
    assert.match(externalFormErrors({ ...emptyExternalForm, model: "x".repeat(257) }).model ?? "", /256/);
  });
});

describe("buildExternalRequest", () => {
  it("trims and leaves out empty optional fields", () => {
    assert.deepEqual(
      buildExternalRequest({ name: "lab", displayName: "  ", upstreamURL: " http://x/v1 ", model: " m ", apiKey: "" }),
      { name: "lab", upstreamURL: "http://x/v1", model: "m" },
    );
  });
  it("sends the display name and key when set", () => {
    const req = buildExternalRequest({ name: "lab", displayName: " Lab ", upstreamURL: "http://x/v1", model: "m", apiKey: "sk-1" });
    assert.equal(req.displayName, "Lab");
    assert.equal(req.apiKey, "sk-1");
  });
});

describe("externalCreateErrors", () => {
  it("puts validation and SSRF errors under their fields", () => {
    assert.deepEqual(
      externalCreateErrors(400, "upstreamURL: host 169.254.169.254 is link-local; model: is required"),
      { upstreamURL: "host 169.254.169.254 is link-local", model: "is required" },
    );
  });
  it("puts a name conflict under name and anything else under form", () => {
    assert.deepEqual(externalCreateErrors(409, "an external endpoint named \"lab\" already exists"), {
      name: "an external endpoint named \"lab\" already exists",
    });
    assert.deepEqual(externalCreateErrors(500, "boom"), { form: "boom" });
    assert.deepEqual(externalCreateErrors(400, "body: bad json"), { form: "body: bad json" });
  });
});

describe("meteringNotice", () => {
  it("is quiet while the add-on works", () => {
    assert.equal(meteringNotice({ enabled: true, healthy: true }), undefined);
    assert.equal(meteringNotice(undefined), undefined);
  });
  it("says the add-on is needed when it is off", () => {
    assert.equal(meteringNotice({ enabled: false, healthy: false }), meteringOffMessage);
  });
  it("says when the add-on is not answering", () => {
    assert.match(meteringNotice({ enabled: true, healthy: false, message: "dial tcp: refused" }) ?? "", /isn't answering \(dial tcp: refused\)/);
  });
  it("speaks up after a metering_unavailable answer", () => {
    assert.equal(isMeteringUnavailable("metering_unavailable"), true);
    assert.equal(isMeteringUnavailable("validation"), false);
    assert.equal(meteringNotice(undefined, [undefined, "metering_unavailable"]), meteringOffMessage);
  });
});
