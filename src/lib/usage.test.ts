import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { UsageRow } from "../api/types.ts";
import {
  addDays,
  axisMax,
  customRange,
  daySeries,
  dimensionOptions,
  formatCompact,
  formatCount,
  groupRows,
  labelEvery,
  meteringState,
  parseDay,
  parseDimension,
  parseRangePreset,
  presetRange,
  rangeDays,
  shortDay,
} from "./usage.ts";

const now = Date.parse("2026-11-29T15:30:00Z");

function row(r: Partial<UsageRow>): UsageRow {
  return { requests: 0, errors: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0, ...r };
}

describe("usage ranges (UTC days, to exclusive)", () => {
  it("parses only real dates", () => {
    assert.equal(parseDay("2026-11-29"), Date.parse("2026-11-29T00:00:00Z"));
    for (const bad of ["", null, undefined, "2026-2-3", "2026-02-30", "29/11/2026", "2026-11-29T00:00:00Z"]) {
      assert.equal(parseDay(bad), undefined, String(bad));
    }
  });

  it("adds days across months and years", () => {
    assert.equal(addDays("2026-11-30", 1), "2026-12-01");
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  });

  it("makes 7d and 30d end with today", () => {
    assert.deepEqual(presetRange(7, now), { from: "2026-11-23", to: "2026-11-30" });
    assert.deepEqual(presetRange(30, now), { from: "2026-10-31", to: "2026-11-30" });
    assert.equal(rangeDays(presetRange(7, now)).length, 7);
  });

  it("uses the UTC day, not the browser's", () => {
    assert.deepEqual(presetRange(1, Date.parse("2026-11-29T23:59:59Z")), { from: "2026-11-29", to: "2026-11-30" });
  });

  it("checks a custom range and makes its end exclusive", () => {
    assert.deepEqual(customRange("2026-11-01", "2026-11-01"), { from: "2026-11-01", to: "2026-11-02" });
    assert.deepEqual(customRange("2026-11-01", "2026-11-29"), { from: "2026-11-01", to: "2026-11-30" });
    assert.ok("error" in customRange("", "2026-11-29"));
    assert.ok("error" in customRange("2026-11-29", "2026-11-01"));
    assert.ok("error" in customRange("2025-01-01", "2026-11-29"));
    assert.ok(!("error" in customRange("2025-10-26", "2026-11-29"))); // exactly 400 days
  });

  it("reads the preset from the URL", () => {
    assert.equal(parseRangePreset(null), "7d");
    assert.equal(parseRangePreset("30d"), "30d");
    assert.equal(parseRangePreset("custom"), "custom");
    assert.equal(parseRangePreset("90d"), "7d");
  });
});

describe("daySeries", () => {
  it("fills days without usage and sums the other dimension", () => {
    const series = daySeries(
      [
        row({ day: "2026-11-24", endpointId: "ep-a", requests: 2, promptTokens: 10, completionTokens: 5 }),
        row({ day: "2026-11-24", endpointId: "ep-b", requests: 1, promptTokens: 3, completionTokens: 4 }),
        row({ day: "2026-11-29", requests: 1, promptTokens: 1, completionTokens: 1 }),
        row({ day: "2026-11-01", requests: 9 }), // outside the range: ignored
      ],
      { from: "2026-11-23", to: "2026-11-30" },
    );
    assert.equal(series.length, 7);
    assert.deepEqual(series[0], { day: "2026-11-23", requests: 0, promptTokens: 0, completionTokens: 0 });
    assert.deepEqual(series[1], { day: "2026-11-24", requests: 3, promptTokens: 13, completionTokens: 9 });
    assert.deepEqual(series[6], { day: "2026-11-29", requests: 1, promptTokens: 1, completionTokens: 1 });
  });
});

describe("groupRows", () => {
  it("sums an endpoint over days, most tokens first, and marks deleted ones", () => {
    const groups = groupRows(
      [
        row({ day: "2026-11-28", endpointId: "ep-a", endpointName: "llama", clusterName: "gpu-1", requests: 1, totalTokens: 10, promptTokens: 6, completionTokens: 4 }),
        row({ day: "2026-11-29", endpointId: "ep-a", endpointName: "llama", clusterName: "gpu-1", requests: 2, errors: 1, totalTokens: 20, promptTokens: 12, completionTokens: 8 }),
        row({ day: "2026-11-29", endpointId: "ep-gone", requests: 1, totalTokens: 50, promptTokens: 25, completionTokens: 25 }),
      ],
      "endpoint",
    );
    assert.equal(groups.length, 2);
    assert.deepEqual(groups[0], {
      key: "ep-gone",
      label: "ep-gone",
      deleted: true,
      requests: 1,
      errors: 0,
      promptTokens: 25,
      completionTokens: 25,
      totalTokens: 50,
    });
    assert.equal(groups[1].label, "llama");
    assert.equal(groups[1].detail, "gpu-1");
    assert.equal(groups[1].href, "/inference/ep-a");
    assert.equal(groups[1].requests, 3);
    assert.equal(groups[1].errors, 1);
    assert.equal(groups[1].totalTokens, 30);
  });

  it("leaves out the cluster for a role that sees no clusters", () => {
    const [g] = groupRows([row({ endpointId: "ep-a", endpointName: "llama", clusterName: "gpu-1" })], "endpoint", {
      showCluster: false,
    });
    assert.equal(g.label, "llama");
    assert.equal(g.detail, undefined);
    assert.equal(g.href, "/inference/ep-a");
  });

  it("groups portal calls without a token per user", () => {
    const groups = groupRows(
      [
        row({ tokenId: "t-1", tokenName: "ci", userId: "u-1", username: "local:alice", totalTokens: 5 }),
        row({ userId: "u-1", username: "local:alice", totalTokens: 3 }),
        row({ userId: "u-2", username: "local:bob", totalTokens: 1 }),
        row({ tokenId: "t-old", userId: "u-2", totalTokens: 1 }),
      ],
      "token",
    );
    assert.deepEqual(
      groups.map((g) => [g.label, g.detail, g.deleted ?? false]),
      [
        ["ci", "local:alice", false],
        ["Portal (signed in)", "local:alice", false],
        ["Portal (signed in)", "local:bob", false],
        ["t-old", "u-2", true],
      ],
    );
  });

  it("labels models and users", () => {
    assert.equal(groupRows([row({ model: "llama-3" })], "model")[0].label, "llama-3");
    assert.equal(groupRows([row({ userId: "u-1", username: "local:alice" })], "user")[0].label, "local:alice");
    const gone = groupRows([row({ userId: "u-9" })], "user")[0];
    assert.equal(gone.label, "u-9");
    assert.equal(gone.deleted, true);
  });
});

describe("dimensions", () => {
  it("offers user to admins only", () => {
    assert.deepEqual(dimensionOptions(false).map((o) => o.value), ["endpoint", "model", "token"]);
    assert.deepEqual(dimensionOptions(true).map((o) => o.value), ["endpoint", "model", "token", "user"]);
    assert.equal(parseDimension("user", false), "endpoint");
    assert.equal(parseDimension("user", true), "user");
    assert.equal(parseDimension("model", false), "model");
    assert.equal(parseDimension(null, true), "endpoint");
    assert.equal(parseDimension("day", true), "endpoint");
  });
});

describe("formatting", () => {
  it("formats counts", () => {
    assert.equal(formatCount(1234567), "1,234,567");
    assert.equal(formatCompact(0), "0");
    assert.equal(formatCompact(950), "950");
    assert.equal(formatCompact(1250), "1.3K");
    assert.equal(formatCompact(2_500_000), "2.5M");
    assert.equal(shortDay("2026-11-29"), "Nov 29");
  });

  it("rounds the axis up to a nice number", () => {
    assert.equal(axisMax(0), 1);
    assert.equal(axisMax(1), 1);
    assert.equal(axisMax(7), 10);
    assert.equal(axisMax(13), 20);
    assert.equal(axisMax(21), 25);
    assert.equal(axisMax(420), 500);
    assert.equal(axisMax(5001), 10000);
  });

  it("labels at most 10 bars", () => {
    assert.equal(labelEvery(7), 1);
    assert.equal(labelEvery(30), 3);
    assert.equal(labelEvery(400), 40);
  });
});

const pods = { linksEnabled: false, sshEnabled: false };

describe("meteringState", () => {
  it("reads the LiteLLM add-on status", () => {
    assert.equal(meteringState(undefined), "unknown");
    assert.equal(meteringState({} as never), "unknown");
    assert.equal(meteringState({ litellm: { enabled: false, healthy: false }, pods }), "off");
    assert.equal(meteringState({ litellm: { enabled: true, healthy: false, message: "connection refused" }, pods }), "unhealthy");
    assert.equal(meteringState({ litellm: { enabled: true, healthy: true }, pods }), "on");
  });
});
