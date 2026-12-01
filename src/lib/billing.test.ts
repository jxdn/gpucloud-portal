import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  billingCodeError,
  billingUsageParams,
  billingViewToParams,
  currentPrice,
  destroyConfirmText,
  effectiveFromISO,
  formatQuantity,
  nextMonth,
  parseBillingView,
  quantityUnit,
  stopConfirmText,
  upcomingPrice,
} from "./billing.ts";

const now = Date.parse("2026-12-01T10:00:00Z");

describe("billing view", () => {
  it("defaults to this month, by month, both kinds", () => {
    const v = parseBillingView(new URLSearchParams(), now, false);
    assert.deepEqual(v, { month: "2026-12", period: "month", by: [] });
    assert.equal(billingViewToParams(v, now).toString(), "");
    assert.equal(billingUsageParams(v).toString(), "from=2026-12-01&to=2027-01-01&by=month");
  });

  it("round-trips through the URL", () => {
    const p = new URLSearchParams("month=2026-11&period=day&by=model,pod,user&kind=gpu&user=u-abcdefghij");
    const v = parseBillingView(p, now, true);
    assert.deepEqual(v, { month: "2026-11", period: "day", by: ["user", "pod", "model"], kind: "gpu", user: "u-abcdefghij" });
    assert.deepEqual(parseBillingView(billingViewToParams(v, now), now, true), v);
    assert.equal(
      billingUsageParams(v).toString(),
      "from=2026-11-01&to=2026-12-01&by=day%2Cuser%2Cpod%2Cmodel&kind=gpu&user=u-abcdefghij",
    );
  });

  it("drops what a role may not use and bad values", () => {
    const p = new URLSearchParams("month=2027-01&period=week&by=user,pod,pod,bogus&kind=both&user=u-abcdefghij");
    assert.deepEqual(parseBillingView(p, now, false), { month: "2026-12", period: "month", by: ["pod"] });
    assert.deepEqual(parseBillingView(new URLSearchParams("month=2026-13&user=bob"), now, true).month, "2026-12");
    assert.equal(parseBillingView(new URLSearchParams("user=bob"), now, true).user, undefined);
  });

  it("rolls over the year", () => {
    assert.equal(nextMonth("2026-12"), "2027-01");
    assert.equal(nextMonth("2026-09"), "2026-10");
  });
});

describe("quantities", () => {
  it("names units and writes 2 decimals", () => {
    assert.equal(quantityUnit("gpu"), "GPU-hours");
    assert.equal(quantityUnit("disk"), "GiB-months");
    assert.equal(formatQuantity(12.3456), "12.35");
    assert.equal(formatQuantity(1234), "1,234.00");
  });
});

describe("prices", () => {
  const r = {
    currency: "USD",
    current: [
      { id: 1, kind: "gpu", model: "H100", priceMicros: 2_500_000, effectiveFrom: "2026-11-01T00:00:00Z", createdAt: "" },
      { id: 2, kind: "disk", priceMicros: 100_000, effectiveFrom: "2026-11-01T00:00:00Z", createdAt: "" },
    ],
    upcoming: [
      { id: 4, kind: "gpu", model: "H100", priceMicros: 2_000_000, effectiveFrom: "2027-02-01T00:00:00Z", createdAt: "" },
      { id: 3, kind: "gpu", model: "H100", priceMicros: 2_200_000, effectiveFrom: "2027-01-01T00:00:00Z", createdAt: "" },
    ],
  };
  it("copes with a hub that sends current: null (no prices set yet)", () => {
    const empty = { currency: "USD", current: null } as unknown as Parameters<typeof currentPrice>[0];
    assert.equal(currentPrice(empty, "gpu", "H100"), undefined);
  });
  it("finds the current and next price", () => {
    assert.equal(currentPrice(r, "gpu", "H100")?.priceMicros, 2_500_000);
    assert.equal(currentPrice(r, "gpu", "A40"), undefined);
    assert.equal(currentPrice(r, "disk")?.priceMicros, 100_000);
    assert.equal(upcomingPrice(r, "gpu", "H100")?.id, 3);
    assert.equal(upcomingPrice(r, "disk"), undefined);
    assert.equal(currentPrice(undefined, "disk"), undefined);
  });
});

describe("texts", () => {
  it("say what keeps costing money", () => {
    assert.match(stopConfirmText, /stops GPU charges/);
    assert.match(stopConfirmText, /still charged until you destroy the pod/);
    assert.match(destroyConfirmText, /cannot be undone\. This also stops disk charges\.$/);
  });
  it("checks billing codes", () => {
    assert.equal(billingCodeError(""), undefined);
    assert.equal(billingCodeError("CS-4242 / grant 7"), undefined);
    assert.ok(billingCodeError("x".repeat(65)));
    assert.ok(billingCodeError("tab\there"));
    assert.ok(billingCodeError("café"));
  });
});

describe("effectiveFromISO", () => {
  it("is now when empty, refuses the past", () => {
    assert.deepEqual(effectiveFromISO("", now), {});
    assert.deepEqual(effectiveFromISO("2020-01-01T00:00", now), { error: "Must not be in the past" });
    assert.deepEqual(effectiveFromISO("soon", now), { error: "Enter a date and time" });
    const r = effectiveFromISO("2027-01-01T00:00", now);
    assert.ok("iso" in r && r.iso && Date.parse(r.iso) === new Date("2027-01-01T00:00").getTime());
  });
});
