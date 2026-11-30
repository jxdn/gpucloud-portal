import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { closeInfo, encodeResize, parseControl, podExecPath, podExecURL, probeInfo, shellPath, shellURL, wsURL } from "./shell.ts";

describe("shellPath and shellURL", () => {
  it("encodes the cluster ID", () => {
    assert.equal(shellPath("c-abc"), "/api/v1/clusters/c-abc/shell");
    assert.equal(shellPath("a/b?c"), "/api/v1/clusters/a%2Fb%3Fc/shell");
  });

  it("uses wss under https and ws only under http", () => {
    assert.equal(shellURL({ protocol: "https:", host: "hub.example:8443" }, "c-1"), "wss://hub.example:8443/api/v1/clusters/c-1/shell");
    assert.equal(shellURL({ protocol: "http:", host: "localhost:5173" }, "c-1"), "ws://localhost:5173/api/v1/clusters/c-1/shell");
  });
});

describe("podExecPath and podExecURL", () => {
  it("points at the pod's exec WebSocket", () => {
    assert.equal(podExecPath("pod-k3jax2m4pq"), "/api/v1/pods/pod-k3jax2m4pq/exec");
    assert.equal(podExecPath("a/b"), "/api/v1/pods/a%2Fb/exec");
    assert.equal(podExecURL({ protocol: "https:", host: "hub.example" }, "pod-1"), "wss://hub.example/api/v1/pods/pod-1/exec");
    assert.equal(podExecURL({ protocol: "http:", host: "127.0.0.1:5173" }, "pod-1"), "ws://127.0.0.1:5173/api/v1/pods/pod-1/exec");
    assert.equal(wsURL({ protocol: "https:", host: "h" }, "/x"), "wss://h/x");
  });
});

describe("encodeResize", () => {
  it("builds the hub's resize message", () => {
    assert.deepEqual(JSON.parse(encodeResize(120, 40)), { type: "resize", cols: 120, rows: 40 });
  });

  it("clamps to 1..1000 and floors", () => {
    assert.deepEqual(JSON.parse(encodeResize(0, 5000)), { type: "resize", cols: 1, rows: 1000 });
    assert.deepEqual(JSON.parse(encodeResize(80.9, -3)), { type: "resize", cols: 80, rows: 1 });
    assert.deepEqual(JSON.parse(encodeResize(Number.NaN, Infinity)), { type: "resize", cols: 1, rows: 1 });
  });
});

describe("parseControl", () => {
  it("reads the ready frame", () => {
    assert.deepEqual(parseControl('{"type":"ready","cluster":"edge-1"}'), { type: "ready", name: "edge-1" });
    assert.deepEqual(parseControl('{"type":"ready","pod":"jl-1"}'), { type: "ready", name: "jl-1" });
    assert.deepEqual(parseControl('{"type":"ready"}'), { type: "ready", name: "" });
  });

  it("ignores unknown and malformed frames", () => {
    for (const s of ['{"type":"other"}', "not json", "null", "42", '"ready"', "[]"]) {
      assert.equal(parseControl(s), undefined, s);
    }
  });
});

describe("closeInfo", () => {
  it("asks for a probe when the upgrade failed", () => {
    assert.deepEqual(closeInfo(1006, "", false), { title: "Could not open the shell", probe: true });
  });

  it("explains the hub's close codes", () => {
    assert.equal(closeInfo(1000, "shell exited", true).title, "The shell exited");
    assert.equal(closeInfo(1000, "shell exited", true).detail, undefined);
    assert.equal(closeInfo(1000, "client disconnected", true).detail, "client disconnected");
    assert.equal(closeInfo(1001, "idle timeout", true).title, "Closed after being idle");
    assert.equal(closeInfo(1001, "session time limit reached", true).title, "Session time limit reached");
    assert.equal(closeInfo(1001, "hub shutting down", true).title, "The hub is restarting");
    assert.deepEqual(closeInfo(1001, "", true), { title: "Closed by the hub", detail: undefined });
    assert.equal(closeInfo(1009, "", true).title, "Input too large");
    assert.deepEqual(closeInfo(1011, "could not start the shell", false), {
      title: "The web shell failed",
      detail: "could not start the shell",
    });
    assert.equal(closeInfo(1006, "", true).title, "Connection lost");
    assert.equal(closeInfo(4000, " x ", true).title, "Disconnected (code 4000)");
    assert.equal(closeInfo(4000, " x ", true).detail, "x");
  });
});

describe("probeInfo", () => {
  const detail = (status: number, code?: string, msg = "") => probeInfo(status, code, msg).detail ?? "";

  it("maps the hub's refusals", () => {
    assert.match(detail(401, "unauthenticated"), /session has expired/);
    assert.match(detail(403, "password_change_required"), /Change your password/);
    assert.match(detail(403, "csrf"), /origin/);
    assert.match(detail(403, "forbidden"), /Only administrators/);
    assert.match(detail(404, "not_found"), /no longer exists/);
    assert.match(detail(503, "cluster_not_connected"), /not connected/);
    assert.match(detail(429, "rate_limited"), /Too many web shells/);
    assert.match(detail(426, "upgrade_required"), /HUB_SHELL_MAX_SESSIONS/);
  });

  it("falls back to the hub's message, then the status", () => {
    assert.equal(detail(500, "internal", "boom"), "boom");
    assert.equal(detail(502), "HTTP 502");
  });

  it("explains pod exec refusals", () => {
    const pod = (status: number, code?: string, msg = "") => probeInfo(status, code, msg, "pod");
    assert.equal(pod(404, "not_found").title, "Could not open the terminal");
    assert.match(pod(404, "not_found").detail ?? "", /pod no longer exists/);
    assert.match(pod(409, "pod_not_running").detail ?? "", /not running/);
    assert.match(pod(503, "cluster_not_connected").detail ?? "", /cluster is not connected/);
    assert.match(pod(429, "too_many_sessions").detail ?? "", /Too many pod terminals.*HUB_POD_EXEC_MAX_SESSIONS/);
    assert.match(pod(429, "rate_limited").detail ?? "", /Too many pod terminals/);
    assert.match(pod(426).detail ?? "", /HUB_POD_EXEC_MAX_SESSIONS/);
    assert.match(pod(401).detail ?? "", /session has expired/);
    assert.match(pod(403, "csrf").detail ?? "", /origin/);
    assert.equal(pod(500, "internal", "boom").detail, "boom");
    assert.deepEqual(closeInfo(1006, "", false, "pod"), { title: "Could not open the terminal", probe: true });
  });
});
