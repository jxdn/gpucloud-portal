import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { expiryOptions, formatExpiry, isExpired, tokenDisplay, tokenNameError, tokenClients } from "./tokens.ts";

const now = Date.parse("2026-11-28T12:00:00Z");
const at = (ms: number) => new Date(now + ms).toISOString();
const min = 60_000;
const hour = 60 * min;
const day = 24 * hour;

describe("formatExpiry", () => {
  const cases: [string | undefined, string][] = [
    [undefined, "never"],
    ["", "never"],
    ["garbage", "unknown"],
    [at(30_000), "in less than a minute"],
    [at(12 * min), "in 12m"],
    [at(5 * hour), "in 5h"],
    [at(47 * hour), "in 47h"],
    [at(48 * hour), "in 2d"],
    [at(90 * day), "in 90d"],
    [at(7 * day - 5_000), "in 7d"],
    [at(2 * day + 13 * hour), "in 3d"],
    [at(0), "expired just now"],
    [at(-30_000), "expired just now"],
    [at(-3 * day), "expired 3d ago"],
  ];
  for (const [iso, want] of cases) {
    it(`${iso} → ${want}`, () => assert.equal(formatExpiry(iso, now), want));
  }
});

describe("isExpired", () => {
  it("is false without an expiry or before it", () => {
    assert.equal(isExpired(undefined, now), false);
    assert.equal(isExpired(at(1), now), false);
    assert.equal(isExpired("garbage", now), false);
  });
  it("is true at and after the expiry", () => {
    assert.equal(isExpired(at(0), now), true);
    assert.equal(isExpired(at(-day), now), true);
  });
});

describe("tokenNameError", () => {
  it("requires a name of at most 64 characters", () => {
    assert.equal(tokenNameError("  "), "Name is required");
    assert.equal(tokenNameError("laptop"), undefined);
    assert.equal(tokenNameError("x".repeat(64)), undefined);
    assert.match(tokenNameError("x".repeat(65)) ?? "", /too long/);
  });
});

describe("expiryOptions", () => {
  it("are Go durations the hub accepts (at most 8760h), with the hub default first-class", () => {
    for (const o of expiryOptions) {
      assert.match(o.value, /^(|0|\d+h)$/);
      if (o.value.endsWith("h")) {
        assert.ok(Number(o.value.slice(0, -1)) <= 8760, o.value);
      }
    }
    assert.ok(expiryOptions.some((o) => o.value === ""));
  });
});

describe("tokenDisplay", () => {
  it("shows the prefix only", () => assert.equal(tokenDisplay("abcdef123456"), "hub_pat_abcdef123456…"));
});

describe("tokenClients", () => {
  it("mentions kubectl only to roles that have it", () => {
    assert.match(tokenClients(true), /kubectl/);
    assert.doesNotMatch(tokenClients(false), /kubectl/);
  });
});
