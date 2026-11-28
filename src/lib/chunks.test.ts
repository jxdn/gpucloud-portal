import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isChunkLoadError } from "./chunks.ts";

describe("isChunkLoadError", () => {
  it("matches each browser's failed dynamic import", () => {
    for (const msg of [
      "Failed to fetch dynamically imported module: https://hub.example/assets/UsersPage-abc123.js",
      "error loading dynamically imported module: https://hub.example/assets/UsersPage-abc123.js",
      "Importing a module script failed.",
      "Unable to preload CSS for /assets/ClusterTerminal-abc123.css",
    ]) {
      assert.equal(isChunkLoadError(new TypeError(msg)), true, msg);
    }
  });

  it("ignores other errors and non-errors", () => {
    assert.equal(isChunkLoadError(new Error("Cannot read properties of undefined")), false);
    assert.equal(isChunkLoadError(new TypeError("Failed to fetch")), false);
    assert.equal(isChunkLoadError("Failed to fetch dynamically imported module"), false);
    assert.equal(isChunkLoadError(undefined), false);
    assert.equal(isChunkLoadError({ status: 404, statusText: "Not Found" }), false);
  });
});
