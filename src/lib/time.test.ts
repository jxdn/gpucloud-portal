import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatRelative, formatTimestamp } from "./time.ts";

const now = Date.parse("2026-11-27T12:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();

describe("formatRelative", () => {
  const cases: [string | undefined, string][] = [
    [undefined, "never"],
    ["", "never"],
    ["not a date", "never"],
    [ago(0), "just now"],
    [ago(4_999), "just now"],
    [ago(-30_000), "just now"], // clock skew
    [ago(5_000), "5s ago"],
    [ago(59_999), "59s ago"],
    [ago(60_000), "1m ago"],
    [ago(59 * 60_000), "59m ago"],
    [ago(60 * 60_000), "1h ago"],
    [ago(23 * 3_600_000 + 59 * 60_000), "23h ago"],
    [ago(24 * 3_600_000), "1d ago"],
    [ago(10 * 24 * 3_600_000), "10d ago"],
  ];
  for (const [input, want] of cases) {
    it(`${String(input)} -> ${want}`, () => assert.equal(formatRelative(input, now), want));
  }
});

describe("formatTimestamp", () => {
  it("renders UTC without milliseconds", () => {
    assert.equal(formatTimestamp("2026-11-27T10:00:00Z"), "2026-11-27 10:00:00 UTC");
    assert.equal(formatTimestamp("2026-11-27T10:00:00.123456789Z"), "2026-11-27 10:00:00 UTC");
  });
  it("converts offsets to UTC", () => {
    assert.equal(formatTimestamp("2026-11-27T18:00:00+08:00"), "2026-11-27 10:00:00 UTC");
  });
  it("is empty for missing or bad input", () => {
    assert.equal(formatTimestamp(undefined), "");
    assert.equal(formatTimestamp("nope"), "");
  });
});
