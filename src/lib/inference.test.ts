import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deleteEndpointConfirmed, deployPath, endpointCounts } from "./inference.ts";

describe("endpointCounts", () => {
  it("counts endpoints per cluster, skipping deleting ones", () => {
    const counts = endpointCounts([
      { clusterId: "c-1", phase: "Ready" },
      { clusterId: "c-1", phase: "Pending" },
      { clusterId: "c-1", phase: "Deleting" },
      { clusterId: "c-2", phase: "Failed" },
      { clusterId: "c-3", phase: "Deleting" },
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
