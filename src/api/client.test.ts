// Run with `npm test` (node:test with Node's built-in TypeScript type stripping).
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  APIError,
  api,
  apiFetch,
  changePasswordPath,
  loginPath,
  parseRetryAfter,
  resetPasswordChangeHandler,
  resetUnauthorizedHandler,
  safeNext,
  setPasswordChangeHandler,
  setUnauthorizedHandler,
} from "./client.ts";

type Call = { url: string; init: RequestInit };

let calls: Call[];
const realFetch = globalThis.fetch;

function mockFetch(status: number, body: string, contentType = "application/json", extra: Record<string, string> = {}) {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    return new Response(status === 204 ? null : body, {
      status,
      headers: { "Content-Type": contentType, ...extra },
    });
  }) as typeof fetch;
}

beforeEach(() => {
  calls = [];
});

afterEach(() => {
  globalThis.fetch = realFetch;
  resetUnauthorizedHandler();
  resetPasswordChangeHandler();
  Reflect.deleteProperty(globalThis, "window");
});

describe("apiFetch", () => {
  it("returns typed JSON and sends same-origin credentials", async () => {
    mockFetch(200, JSON.stringify([{ id: "c-1", name: "edge-1" }]));
    const got = await api.get<{ id: string; name: string }[]>("/api/v1/clusters");
    assert.deepEqual(got, [{ id: "c-1", name: "edge-1" }]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "/api/v1/clusters");
    assert.equal(calls[0].init.method, "GET");
    assert.equal(calls[0].init.credentials, "same-origin");
    assert.equal(calls[0].init.body, undefined);
  });

  it("JSON-encodes the body", async () => {
    mockFetch(201, JSON.stringify({ ok: true }));
    await api.post("/api/v1/clusters", { name: "edge-1" });
    assert.equal(calls[0].init.method, "POST");
    assert.equal(calls[0].init.body, JSON.stringify({ name: "edge-1" }));
    const headers = calls[0].init.headers as Record<string, string>;
    assert.equal(headers["Content-Type"], "application/json");
  });

  it("returns undefined for 204", async () => {
    mockFetch(204, "");
    assert.equal(await api.delete("/api/v1/clusters/c-1"), undefined);
  });

  it("refuses absolute and protocol-relative URLs", async () => {
    mockFetch(200, "{}");
    await assert.rejects(apiFetch("https://evil.example/api"), /same-origin/);
    await assert.rejects(apiFetch("//evil.example/api"), /same-origin/);
    assert.equal(calls.length, 0);
  });
});

describe("APIError parsing", () => {
  it("uses the hub's {error, code} body", async () => {
    mockFetch(409, JSON.stringify({ error: "name already taken", code: "conflict" }));
    const err = await apiFetch("/api/v1/clusters").catch((e: unknown) => e);
    assert.ok(err instanceof APIError);
    assert.equal(err.status, 409);
    assert.equal(err.message, "name already taken");
    assert.equal(err.code, "conflict");
  });

  it("accepts a body without a code", async () => {
    mockFetch(500, JSON.stringify({ error: "boom" }));
    const err = await apiFetch("/api/v1/clusters").catch((e: unknown) => e);
    assert.ok(err instanceof APIError);
    assert.equal(err.message, "boom");
    assert.equal(err.code, undefined);
  });

  it("falls back to the status for non-JSON bodies", async () => {
    mockFetch(502, "<html>Bad Gateway</html>", "text/html");
    const err = await apiFetch("/api/v1/clusters").catch((e: unknown) => e);
    assert.ok(err instanceof APIError);
    assert.equal(err.status, 502);
    assert.equal(err.message, "HTTP 502");
    assert.equal(err.code, undefined);
  });

  it("falls back to the status for JSON without an error string", async () => {
    mockFetch(404, JSON.stringify({ message: "nope" }));
    const err = await apiFetch("/api/v1/x").catch((e: unknown) => e);
    assert.ok(err instanceof APIError);
    assert.equal(err.message, "HTTP 404");
  });
});

describe("401 hook", () => {
  it("runs the handler on 401 and still throws", async () => {
    let hits = 0;
    setUnauthorizedHandler(() => hits++);
    mockFetch(401, JSON.stringify({ error: "unauthenticated", code: "unauthenticated" }));
    const err = await api.get("/api/v1/auth/me").catch((e: unknown) => e);
    assert.ok(err instanceof APIError);
    assert.equal(err.code, "unauthenticated");
    assert.equal(hits, 1);
  });

  it("does not run on other errors", async () => {
    let hits = 0;
    setUnauthorizedHandler(() => hits++);
    mockFetch(403, JSON.stringify({ error: "forbidden", code: "forbidden" }));
    await assert.rejects(api.get("/api/v1/users"), APIError);
    assert.equal(hits, 0);
  });

  it("can be skipped per request (login form)", async () => {
    let hits = 0;
    setUnauthorizedHandler(() => hits++);
    mockFetch(401, JSON.stringify({ error: "invalid username or password", code: "invalid_credentials" }));
    const err = await apiFetch("/api/v1/auth/login", {
      method: "POST",
      body: { provider: "local", username: "admin", password: "x" },
      skipUnauthorizedHandler: true,
    }).catch((e: unknown) => e);
    assert.ok(err instanceof APIError);
    assert.equal(err.code, "invalid_credentials");
    assert.equal(hits, 0);
  });

  it("by default sends the browser to /login?next=<path>", async () => {
    const assigned: string[] = [];
    Reflect.set(globalThis, "window", {
      location: {
        pathname: "/clusters/c-1",
        search: "?tab=terminal",
        assign: (url: string) => assigned.push(url),
      },
    });
    mockFetch(401, JSON.stringify({ error: "unauthenticated", code: "unauthenticated" }));
    await assert.rejects(api.get("/api/v1/clusters/c-1"), APIError);
    assert.deepEqual(assigned, ["/login?next=%2Fclusters%2Fc-1%3Ftab%3Dterminal"]);
  });

  it("does not redirect when already on /login", async () => {
    const assigned: string[] = [];
    Reflect.set(globalThis, "window", {
      location: { pathname: "/login", search: "", assign: (url: string) => assigned.push(url) },
    });
    mockFetch(401, JSON.stringify({ error: "unauthenticated", code: "unauthenticated" }));
    await assert.rejects(api.get("/api/v1/auth/me"), APIError);
    assert.deepEqual(assigned, []);
  });
});

describe("login redirect helpers", () => {
  it("loginPath encodes next", () => {
    assert.equal(loginPath("/inference?x=1"), "/login?next=%2Finference%3Fx%3D1");
  });

  it("safeNext only allows local paths", () => {
    assert.equal(safeNext("/clusters/c-1"), "/clusters/c-1");
    assert.equal(safeNext(null), "/");
    assert.equal(safeNext(""), "/");
    assert.equal(safeNext("https://evil.example"), "/");
    assert.equal(safeNext("//evil.example"), "/");
    assert.equal(safeNext("/\\evil.example"), "/");
    assert.equal(safeNext("javascript:alert(1)"), "/");
  });
});

describe("Retry-After", () => {
  it("is parsed into APIError.retryAfter", async () => {
    mockFetch(429, JSON.stringify({ error: "slow down", code: "rate_limited" }), "application/json", { "Retry-After": "17" });
    const err = await api.post("/api/v1/auth/login", {}).catch((e: unknown) => e);
    assert.ok(err instanceof APIError);
    assert.equal(err.retryAfter, 17);
  });

  it("parseRetryAfter only accepts whole seconds", () => {
    assert.equal(parseRetryAfter(null), undefined);
    assert.equal(parseRetryAfter(""), undefined);
    assert.equal(parseRetryAfter(" 30 "), 30);
    assert.equal(parseRetryAfter("1.5"), undefined);
    assert.equal(parseRetryAfter("Wed, 21 Oct 2026 07:28:00 GMT"), undefined);
  });
});

describe("password change hook", () => {
  it("runs on 403 password_change_required only", async () => {
    let hits = 0;
    setPasswordChangeHandler(() => hits++);
    mockFetch(403, JSON.stringify({ error: "change it", code: "password_change_required" }));
    const err = await api.get("/api/v1/clusters").catch((e: unknown) => e);
    assert.ok(err instanceof APIError);
    assert.equal(err.code, "password_change_required");
    assert.equal(hits, 1);

    mockFetch(403, JSON.stringify({ error: "forbidden", code: "forbidden" }));
    await assert.rejects(api.get("/api/v1/users"), APIError);
    assert.equal(hits, 1);
  });

  it("by default sends the browser to /change-password?next=<path>", async () => {
    const assigned: string[] = [];
    Reflect.set(globalThis, "window", {
      location: { pathname: "/inference", search: "", assign: (url: string) => assigned.push(url) },
    });
    mockFetch(403, JSON.stringify({ error: "change it", code: "password_change_required" }));
    await assert.rejects(api.get("/api/v1/inference"), APIError);
    assert.deepEqual(assigned, ["/change-password?next=%2Finference"]);
  });

  it("does not redirect from the change-password page", async () => {
    const assigned: string[] = [];
    Reflect.set(globalThis, "window", {
      location: { pathname: "/change-password", search: "", assign: (url: string) => assigned.push(url) },
    });
    mockFetch(403, JSON.stringify({ error: "change it", code: "password_change_required" }));
    await assert.rejects(api.get("/api/v1/clusters"), APIError);
    assert.deepEqual(assigned, []);
  });

  it("changePasswordPath encodes next", () => {
    assert.equal(changePasswordPath("/clusters?x=1&y=2"), "/change-password?next=%2Fclusters%3Fx%3D1%26y%3D2");
  });
});
