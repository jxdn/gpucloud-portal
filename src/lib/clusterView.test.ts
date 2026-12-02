import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { APIError } from "../api/client.ts";
import type { ClusterPod, NodeResources } from "../api/types.ts";
import {
  filterPods,
  flatNode,
  formatAge,
  formatCores,
  formatGiB,
  namespaceOptions,
  percent,
  podStatus,
  statusTone,
  viewError,
} from "./clusterView.ts";

const amounts = {
  cpuCapacityMilli: 8000,
  cpuAllocatableMilli: 7800,
  cpuRequestedMilli: 2500,
  memoryCapacityBytes: 32 * 1024 ** 3,
  memoryAllocatableBytes: 31 * 1024 ** 3,
  memoryRequestedBytes: 4 * 1024 ** 3,
  gpuCapacity: 4,
  gpuAllocatable: 4,
  gpuRequested: 1,
  podCount: 7,
};

function pod(p: Partial<ClusterPod>): ClusterPod {
  return {
    namespace: "default",
    name: "web-0",
    phase: "Running",
    ready: "1/1",
    restarts: 0,
    createdAt: "2026-12-01T00:00:00Z",
    cpuRequestMilli: 0,
    memoryRequestBytes: 0,
    gpuRequest: 0,
    ...p,
  };
}

describe("flatNode", () => {
  it("reads the hub's flat JSON", () => {
    const n = flatNode({ name: "n1", ready: true, unschedulable: false, ...amounts } as unknown as NodeResources);
    assert.equal(n.cpuAllocatableMilli, 7800);
    assert.equal(n.name, "n1");
  });
  it("reads the nested shape tygo generates", () => {
    const n = flatNode({ name: "n1", ready: true, unschedulable: true, ResourceTotals: amounts });
    assert.equal(n.gpuRequested, 1);
    assert.equal(n.unschedulable, true);
    assert.equal("ResourceTotals" in n, false);
  });
});

describe("formatting", () => {
  it("formats cores from milli-cores", () => {
    assert.deepEqual([formatCores(4000), formatCores(3500), formatCores(250), formatCores(0), formatCores(1234)], ["4", "3.5", "0.25", "0", "1.23"]);
  });
  it("formats GiB from bytes", () => {
    assert.deepEqual([formatGiB(16 * 1024 ** 3), formatGiB(1.55 * 1024 ** 3), formatGiB(512 * 1024 ** 2), formatGiB(1024), formatGiB(0)], ["16", "1.6", "0.5", "<0.1", "0"]);
  });
  it("gives percentages, none of nothing", () => {
    assert.deepEqual([percent(1, 4), percent(2500, 7800), percent(5, 0), percent(9, 8)], [25, 32, undefined, 113]);
  });
  it("gives kubectl ages", () => {
    const now = Date.parse("2026-12-02T00:00:00Z");
    assert.deepEqual(
      [
        formatAge("2026-12-01T23:59:15Z", now),
        formatAge("2026-12-01T23:48:00Z", now),
        formatAge("2026-12-01T21:00:00Z", now),
        formatAge("2026-11-27T00:00:00Z", now),
        formatAge("2026-12-02T00:00:09Z", now),
        formatAge("nope", now),
      ],
      ["45s", "12m", "3h", "5d", "0s", "-"],
    );
  });
});

describe("pods", () => {
  it("shows the reason before the phase", () => {
    assert.equal(podStatus(pod({ phase: "Running", reason: "CrashLoopBackOff" })), "CrashLoopBackOff");
    assert.equal(podStatus(pod({ phase: "Pending" })), "Pending");
  });
  it("colours the status", () => {
    assert.deepEqual(
      [
        statusTone(pod({})),
        statusTone(pod({ phase: "Pending" })),
        statusTone(pod({ phase: "Running", reason: "Terminating" })),
        statusTone(pod({ phase: "Succeeded", reason: "Completed" })),
        statusTone(pod({ phase: "Running", reason: "CrashLoopBackOff" })),
        statusTone(pod({ phase: "Failed", reason: "Evicted" })),
      ],
      ["ok", "warn", "warn", "muted", "bad", "bad"],
    );
  });
  it("filters by name", () => {
    const pods = [pod({ name: "vllm-abc" }), pod({ name: "Web-1" })];
    assert.deepEqual(filterPods(pods, " web ").map((p) => p.name), ["Web-1"]);
    assert.equal(filterPods(pods, "").length, 2);
  });
  it("keeps the selected namespace in the options", () => {
    assert.deepEqual(namespaceOptions(["a", "c"], "b"), ["a", "b", "c"]);
    assert.deepEqual(namespaceOptions(["a"], "a"), ["a"]);
    assert.deepEqual(namespaceOptions(undefined, ""), []);
  });
});

describe("viewError", () => {
  it("explains a disconnected agent", () => {
    assert.match(viewError(new APIError(503, "not connected", "cluster_not_connected")).message, /agent is not connected/);
  });
  it("passes on the cluster's 403 and suggests hub-workloads for pods", () => {
    const err = new APIError(403, 'cluster "c1" denied it: pods is forbidden', "forbidden");
    assert.deepEqual(viewError(err, ""), {
      message: 'Your cluster role can\'t see this: cluster "c1" denied it: pods is forbidden',
      suggestNamespace: "hub-workloads",
    });
    assert.equal(viewError(err, "hub-workloads").suggestNamespace, undefined);
    assert.equal(viewError(err).suggestNamespace, undefined);
  });
  it("explains a 502 and anything else", () => {
    assert.match(viewError(new APIError(502, "timeout", "bad_gateway")).message, /didn't answer: timeout/);
    assert.equal(viewError(new Error("offline")).message, "offline");
  });
});
