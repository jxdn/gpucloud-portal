import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { APIError } from "./client.ts";
import { errorMessage, isConflict, isNotFound } from "./errors.ts";

describe("errorMessage", () => {
  it("keeps the hub's message", () => {
    assert.equal(errorMessage(new APIError(409, 'a cluster named "edge-1" already exists', "conflict")),
      'a cluster named "edge-1" already exists');
    assert.equal(errorMessage(new APIError(404, 'cluster "c-1" not found', "not_found")), 'cluster "c-1" not found');
  });
  it("explains a role 403", () => {
    assert.match(errorMessage(new APIError(403, "forbidden", "forbidden")), /don't have permission/);
  });
  it("explains a 403 from /k8s/* for a role without kubectl", () => {
    assert.equal(errorMessage(new APIError(403, "forbidden: no kube access", "no_kube_access")), "Your role has no kubectl access.");
  });
  it("keeps other 403 messages as they are", () => {
    assert.equal(errorMessage(new APIError(403, "Origin not allowed", "csrf")), "Origin not allowed");
  });
  it("handles plain errors and junk", () => {
    assert.equal(errorMessage(new Error("Failed to fetch")), "Failed to fetch");
    assert.equal(errorMessage("x"), "Something went wrong.");
    assert.equal(errorMessage(undefined), "Something went wrong.");
  });
});

describe("error predicates", () => {
  it("detects 404 and 409", () => {
    assert.equal(isNotFound(new APIError(404, "x")), true);
    assert.equal(isNotFound(new APIError(400, "x")), false);
    assert.equal(isNotFound(new Error("x")), false);
    assert.equal(isConflict(new APIError(409, "x", "conflict")), true);
    assert.equal(isConflict(new APIError(400, "x", "validation")), false);
  });
});
