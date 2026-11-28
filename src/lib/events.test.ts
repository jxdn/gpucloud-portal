import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { actorOptions, eventTypeOptions } from "./events.ts";

describe("eventTypeOptions", () => {
  it("offers only cluster and endpoint types below admin", () => {
    const types = eventTypeOptions(false);
    assert.ok(types.includes("endpoint.created"));
    assert.ok(types.every((t) => t.startsWith("cluster.") || t.startsWith("endpoint.")));
  });

  it("adds shell, kube and auth types for admins", () => {
    const types = eventTypeOptions(true);
    assert.ok(types.includes("auth.login_failed"));
    assert.ok(types.includes("shell.opened"));
    assert.ok(types.includes("k8s.request"));
    assert.equal(new Set(types).size, types.length);
  });
});

describe("actorOptions", () => {
  it("lists distinct actors, sorted, skipping empty ones", () => {
    assert.deepEqual(
      actorOptions([{ actor: "system" }, { actor: "local:admin" }, {}, { actor: "system" }, { actor: "" }]),
      ["local:admin", "system"],
    );
  });

  it("keeps the current filter even if no loaded event has it", () => {
    assert.deepEqual(actorOptions([], "local:bob"), ["local:bob"]);
    assert.deepEqual(actorOptions(undefined), []);
  });
});
