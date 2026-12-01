import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  diskPerHourMicros,
  formatCents,
  formatMicros,
  hourlyEstimateMicros,
  microsToDollars,
  parseDollarsToMicros,
} from "./money.ts";

describe("formatMicros", () => {
  it("writes cents, rounding half away from zero", () => {
    assert.equal(formatMicros(2_500_000), "$2.50");
    assert.equal(formatMicros(0), "$0.00");
    assert.equal(formatMicros(1_234_567_890), "$1,234.57");
    assert.equal(formatMicros(15_000), "$0.02");
    assert.equal(formatMicros(14_999), "$0.01");
    assert.equal(formatMicros(-2_500_000), "-$2.50");
  });
  it("shows up to 4 decimals under a cent", () => {
    assert.equal(formatMicros(1_370), "$0.0014");
    assert.equal(formatMicros(5_000), "$0.005");
    assert.equal(formatMicros(9_999), "$0.01");
    assert.equal(formatMicros(40), "$0.00");
  });
  it("uses the currency's symbol", () => {
    assert.equal(formatMicros(1_000_000, "EUR"), "€1.00");
    assert.equal(formatCents(123456, "USD"), "$1,234.56");
    assert.equal(formatCents(5), "$0.05");
  });
});

describe("parseDollarsToMicros", () => {
  it("parses without float maths", () => {
    assert.deepEqual(parseDollarsToMicros("2.50"), { micros: 2_500_000 });
    assert.deepEqual(parseDollarsToMicros("$ 0.1"), { micros: 100_000 });
    assert.deepEqual(parseDollarsToMicros("0.000001"), { micros: 1 });
    assert.deepEqual(parseDollarsToMicros(".5"), { micros: 500_000 });
    assert.deepEqual(parseDollarsToMicros("1,000"), { micros: 1_000_000_000 });
    // 0.29 is 0.28999… as a float; the string parse is exact.
    assert.deepEqual(parseDollarsToMicros("0.29"), { micros: 290_000 });
  });
  it("round-trips", () => {
    for (const s of ["2.5", "0.000001", "12", "1.234567", "0"]) {
      const r = parseDollarsToMicros(s);
      assert.ok("micros" in r);
      assert.equal(microsToDollars(r.micros), s);
    }
  });
  it("refuses bad input", () => {
    assert.ok("error" in parseDollarsToMicros("1.2345678"));
    assert.ok("error" in parseDollarsToMicros("-1"));
    assert.ok("error" in parseDollarsToMicros(""));
    assert.ok("error" in parseDollarsToMicros("abc"));
    assert.ok("error" in parseDollarsToMicros("."));
    assert.ok("error" in parseDollarsToMicros("1e3"));
    assert.ok("error" in parseDollarsToMicros("1000001"));
  });
});

describe("hourly estimate", () => {
  it("splits a GiB-month over 730 hours", () => {
    // 50 GiB at $0.10 per GiB-month: $5 a month, $0.0068 an hour.
    assert.equal(diskPerHourMicros(50, 100_000), 6_849);
    assert.equal(formatMicros(diskPerHourMicros(50, 100_000)), "$0.0068");
    assert.equal(diskPerHourMicros(730, 1_000_000), 1_000_000);
  });
  it("adds GPUs and disk", () => {
    assert.deepEqual(hourlyEstimateMicros(2, 2_500_000, 50, 100_000), { micros: 5_006_849, priced: true });
    assert.equal(formatMicros(hourlyEstimateMicros(2, 2_500_000, 50, 100_000).micros), "$5.01");
    assert.deepEqual(hourlyEstimateMicros(1, undefined, 50, 100_000), { micros: 6_849, priced: false });
  });
});
