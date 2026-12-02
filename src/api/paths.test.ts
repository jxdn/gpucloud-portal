import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  billingStatementPath,
  billingUsagePath,
  clusterPodSettingsPath,
  clusterResourcesPath,
  clusterWorkloadsPath,
  externalEndpointPath,
  externalEndpointsPath,
  podActionPath,
  podEventsPath,
  podOffersPath,
  podLinksPath,
  podPath,
  podsListFor,
  clusterPath,
  endpointChatPath,
  eventsPath,
  inferenceListFor,
  inferencePath,
  tokenPath,
  usageExportPath,
  usagePath,
  userPath,
  userResetPasswordPath,
} from "./paths.ts";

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

  it("adds the actor and type filters", () => {
    assert.equal(
      eventsPath({ actor: "local:admin", type: "endpoint.created" }),
      "/api/v1/events?actor=local%3Aadmin&type=endpoint.created",
    );
    assert.equal(eventsPath({ actor: "", type: "" }), "/api/v1/events");
  });

  it("builds the inference paths", () => {
    assert.equal(inferenceListFor(), "/api/v1/inference");
    assert.equal(inferenceListFor(""), "/api/v1/inference");
    assert.equal(inferenceListFor("c-1"), "/api/v1/inference?clusterId=c-1");
    assert.equal(inferenceListFor("a&b"), "/api/v1/inference?clusterId=a%26b");
    assert.equal(inferencePath("ep-7hd2kq9wzn"), "/api/v1/inference/ep-7hd2kq9wzn");
    assert.equal(inferencePath("../x"), "/api/v1/inference/..%2Fx");
  });

  it("builds a same-origin chat path for Try it", () => {
    assert.equal(endpointChatPath("ep-7hd2kq9wzn"), "/ep/ep-7hd2kq9wzn/v1/chat/completions");
    assert.equal(endpointChatPath("a/b"), "/ep/a%2Fb/v1/chat/completions");
  });
});

describe("auth paths", () => {
  it("encodes token and user IDs", () => {
    assert.equal(tokenPath("t-1/x"), "/api/v1/tokens/t-1%2Fx");
    assert.equal(userPath("u-1"), "/api/v1/users/u-1");
    assert.equal(userResetPasswordPath("u 1"), "/api/v1/users/u%201/reset-password");
  });

  it("builds the usage and CSV export queries", () => {
    const p = { from: "2026-11-23", to: "2026-11-30", groupBy: ["day", "endpoint"] };
    assert.equal(usagePath(p), "/api/v1/usage?from=2026-11-23&to=2026-11-30&groupBy=day%2Cendpoint");
    assert.equal(
      usageExportPath({ ...p, groupBy: ["day"], endpointId: "ep-1", userId: "u-1" }),
      "/api/v1/usage/export.csv?from=2026-11-23&to=2026-11-30&groupBy=day&endpointId=ep-1&userId=u-1",
    );
    assert.equal(usagePath({ ...p, endpointId: "", userId: "" }), "/api/v1/usage?from=2026-11-23&to=2026-11-30&groupBy=day%2Cendpoint");
  });

  it("builds the GPU pod paths", () => {
    assert.equal(podsListFor(false), "/api/v1/pods");
    assert.equal(podsListFor(true), "/api/v1/pods?all=true");
    assert.equal(podOffersPath(new URLSearchParams()), "/api/v1/pods/offers");
    assert.equal(podOffersPath(new URLSearchParams("model=H100&gpus=2")), "/api/v1/pods/offers?model=H100&gpus=2");
    assert.equal(podPath("pod-abc"), "/api/v1/pods/pod-abc");
    assert.equal(podPath("../x"), "/api/v1/pods/..%2Fx");
    assert.equal(podActionPath("pod-abc", "restart"), "/api/v1/pods/pod-abc/restart");
    assert.equal(podEventsPath("pod-abc"), "/api/v1/pods/pod-abc/events");
    assert.equal(podLinksPath("pod-abc"), "/api/v1/pods/pod-abc/links");
    assert.equal(clusterPodSettingsPath("c-1"), "/api/v1/clusters/c-1/pod-settings");
  });

  it("builds the cluster view paths", () => {
    assert.equal(clusterResourcesPath("c 1"), "/api/v1/clusters/c%201/resources");
    assert.equal(clusterWorkloadsPath("c-1"), "/api/v1/clusters/c-1/workloads");
    assert.equal(clusterWorkloadsPath("c-1", ""), "/api/v1/clusters/c-1/workloads");
    assert.equal(clusterWorkloadsPath("c-1", "hub-workloads"), "/api/v1/clusters/c-1/workloads?namespace=hub-workloads");
  });

  it("builds the billing paths", () => {
    const q = new URLSearchParams("from=2026-11-01&to=2026-12-01&by=month");
    assert.equal(billingUsagePath(q), "/api/v1/billing/usage?from=2026-11-01&to=2026-12-01&by=month");
    assert.equal(billingUsagePath(q, true), "/api/v1/billing/usage/export.csv?from=2026-11-01&to=2026-12-01&by=month");
    assert.equal(billingStatementPath("2026-11"), "/api/v1/billing/statements?month=2026-11");
  });
});

describe("external endpoint paths", () => {
  it("lists and addresses one by ID", () => {
    assert.equal(externalEndpointsPath, "/api/v1/external-endpoints");
    assert.equal(externalEndpointPath("ext-aaaaaaaaaa"), "/api/v1/external-endpoints/ext-aaaaaaaaaa");
    assert.equal(externalEndpointPath("a/b"), "/api/v1/external-endpoints/a%2Fb");
  });
});
