import assert from "node:assert/strict";
import { it } from "node:test";
import { statusTone } from "./status.ts";

it("maps statuses and phases to pill tones", () => {
  assert.equal(statusTone("Connected"), "ok");
  assert.equal(statusTone("Ready"), "ok");
  assert.equal(statusTone("Pending"), "progress");
  assert.equal(statusTone("Deploying"), "progress");
  assert.equal(statusTone("Deleting"), "progress");
  assert.equal(statusTone("Failed"), "error");
  assert.equal(statusTone("Disconnected"), "idle");
  assert.equal(statusTone("SomethingNew"), "idle");
});
