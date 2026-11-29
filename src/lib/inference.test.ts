import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { InferenceEndpoint, InferenceEndpointSummary } from "../api/types.ts";
import { deleteEndpointConfirmed, deployPath, endpointCounts, isFullEndpoint } from "./inference.ts";

function full(clusterId: string, phase: string): InferenceEndpoint {
  return {
    id: "ep-1",
    clusterId,
    clusterName: clusterId,
    name: "llama",
    runtime: "mock",
    model: "mock",
    gpus: 0,
    replicas: 1,
    phase,
    readyReplicas: 1,
    url: "https://hub.example/ep/ep-1/v1",
    createdAt: "2026-11-29T00:00:00Z",
    updatedAt: "2026-11-29T00:00:00Z",
  };
}

const summary: InferenceEndpointSummary = {
  id: "ep-2",
  name: "qwen",
  model: "Qwen/Qwen2.5-0.5B-Instruct",
  phase: "Ready",
  url: "https://hub.example/ep/ep-2/v1",
};

describe("isFullEndpoint (doc 10 §2: a user gets the summary)", () => {
  it("tells the two shapes apart", () => {
    assert.equal(isFullEndpoint(full("c-1", "Ready")), true);
    assert.equal(isFullEndpoint(summary), false);
  });
});

describe("endpointCounts", () => {
  it("counts endpoints per cluster, skipping deleting ones", () => {
    const counts = endpointCounts([
      full("c-1", "Ready"),
      full("c-1", "Pending"),
      full("c-1", "Deleting"),
      full("c-2", "Failed"),
      full("c-3", "Deleting"),
      summary,
    ]);
    assert.equal(counts.get("c-1"), 2);
    assert.equal(counts.get("c-2"), 1);
    assert.equal(counts.get("c-3"), undefined);
  });

  it("is empty while the list loads", () => {
    assert.equal(endpointCounts(undefined).size, 0);
  });
});

describe("deleteEndpointConfirmed", () => {
  it("needs the exact name, ignoring surrounding spaces", () => {
    assert.equal(deleteEndpointConfirmed("qwen-small", "qwen-small"), true);
    assert.equal(deleteEndpointConfirmed(" qwen-small\n", "qwen-small"), true);
    assert.equal(deleteEndpointConfirmed("qwen", "qwen-small"), false);
    assert.equal(deleteEndpointConfirmed("", ""), false);
  });
});

describe("deployPath", () => {
  it("prefills the cluster when given", () => {
    assert.equal(deployPath(), "/inference/new");
    assert.equal(deployPath(""), "/inference/new");
    assert.equal(deployPath("c-1"), "/inference/new?clusterId=c-1");
    assert.equal(deployPath("a&b"), "/inference/new?clusterId=a%26b");
  });
});
