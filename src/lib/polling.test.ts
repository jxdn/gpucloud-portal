import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clusterRefetchMs, endpointRefetchMs, fastRefetchMs, listRefetchMs, slowRefetchMs, waitForConnectedMs } from "./polling.ts";

describe("polling intervals (spec 09 §11.2)", () => {
  it("uses 5 s for lists, 2 s and 10 s for detail pages", () => {
    assert.equal(listRefetchMs, 5_000);
    assert.equal(fastRefetchMs, 2_000);
    assert.equal(slowRefetchMs, 10_000);
  });

  it("polls a cluster fast until it is Connected", () => {
    assert.equal(clusterRefetchMs(undefined), 2_000);
    assert.equal(clusterRefetchMs("Pending"), 2_000);
    assert.equal(clusterRefetchMs("Disconnected"), 2_000);
    assert.equal(clusterRefetchMs("Connected"), 10_000);
  });

  it("stops waiting once the new cluster is Connected", () => {
    assert.equal(waitForConnectedMs(undefined), 2_000);
    assert.equal(waitForConnectedMs("Pending"), 2_000);
    assert.equal(waitForConnectedMs("Connected"), false);
  });

  it("polls an endpoint fast until it is Ready or Failed", () => {
    for (const phase of [undefined, "Pending", "Deploying", "Deleting"]) {
      assert.equal(endpointRefetchMs(phase), 2_000, String(phase));
    }
    assert.equal(endpointRefetchMs("Ready"), 10_000);
    assert.equal(endpointRefetchMs("Failed"), 10_000);
  });
});
