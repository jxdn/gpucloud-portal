import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { APIError } from "../api/client.ts";
import { changePasswordErrorMessage, defaultProvider, isLocalUser, loginErrorMessage } from "./auth.ts";

describe("loginErrorMessage", () => {
  it("maps the hub's login codes", () => {
    assert.equal(loginErrorMessage(new APIError(401, "x", "invalid_credentials")), "Wrong username or password.");
    assert.match(loginErrorMessage(new APIError(403, "x", "no_access")), /no access/);
    assert.match(loginErrorMessage(new APIError(403, "x", "account_disabled")), /disabled/);
    assert.match(loginErrorMessage(new APIError(503, "x", "provider_unavailable")), /unavailable/);
    assert.match(loginErrorMessage(new APIError(403, "x", "csrf")), /origin/);
  });

  it("uses Retry-After for rate limits", () => {
    assert.equal(
      loginErrorMessage(new APIError(429, "x", "rate_limited", 42)),
      "Too many sign-in attempts. Try again in 42 seconds.",
    );
    assert.match(loginErrorMessage(new APIError(429, "x", "rate_limited", 1)), /in a second/);
    assert.match(loginErrorMessage(new APIError(429, "x")), /Wait a minute/);
  });

  it("falls back to the hub's message or a network error", () => {
    assert.equal(loginErrorMessage(new APIError(500, "internal error")), "internal error");
    assert.equal(loginErrorMessage(new TypeError("Failed to fetch")), "Failed to fetch");
    assert.equal(loginErrorMessage("??"), "Could not reach the hub.");
  });
});

describe("changePasswordErrorMessage", () => {
  it("maps a wrong current password and the policy message", () => {
    assert.equal(changePasswordErrorMessage(new APIError(401, "x", "invalid_credentials")), "Your current password is wrong.");
    assert.equal(
      changePasswordErrorMessage(new APIError(400, "newPassword: password is too common", "validation")),
      "New password: password is too common",
    );
    assert.match(changePasswordErrorMessage(new APIError(429, "x", "rate_limited", 5)), /in 5 seconds/);
  });
});

describe("defaultProvider", () => {
  it("prefers local, then the first, then local", () => {
    const ldap = { id: "corp", type: "ldap", displayName: "Corp" };
    const local = { id: "local", type: "local", displayName: "Local" };
    assert.equal(defaultProvider([ldap, local]), "local");
    assert.equal(defaultProvider([ldap]), "corp");
    assert.equal(defaultProvider([]), "local");
  });
});

describe("isLocalUser", () => {
  it("checks the provider", () => {
    assert.equal(isLocalUser({ providerId: "local" }), true);
    assert.equal(isLocalUser({ providerId: "corp" }), false);
    assert.equal(isLocalUser(undefined), false);
  });
});
