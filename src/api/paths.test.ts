import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clusterPath, eventsPath } from "./paths.ts";

describe("paths", () => {
  it("encodes the cluster ID", () => {
    assert.equal(clusterPath("c-k3jax2m4pq"), "/api/v1/clusters/c-k3jax2m4pq");
    assert.equal(clusterPath("../users"), "/api/v1/clusters/..%2Fusers");
  });

  it("builds the events query from the set filters only", () => {
    assert.equal(eventsPath(), "/api/v1/events");
    assert.equal(eventsPath({ clusterId: "" }), "/api/v1/events");
    assert.equal(eventsPath({ clusterId: "c-1", limit: 50 }), "/api/v1/events?clusterId=c-1&limit=50");
    assert.equal(eventsPath({ endpointId: "ep-1" }), "/api/v1/events?endpointId=ep-1");
    assert.equal(eventsPath({ clusterId: "a&b=c" }), "/api/v1/events?clusterId=a%26b%3Dc");
  });
});
