import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeUsername, roleDescription, roleTitle, roles, userStatus, usernameError } from "./users.ts";

describe("usernameError", () => {
  it("accepts valid usernames after normalizing", () => {
    for (const s of ["alice", " Bob ", "a", "j.doe_2-x", "a".repeat(64)]) {
      assert.equal(usernameError(s), undefined, s);
    }
    assert.equal(normalizeUsername(" Bob "), "bob");
  });

  it("rejects invalid usernames", () => {
    assert.equal(usernameError(" "), "Username is required");
    assert.match(usernameError("a".repeat(65)) ?? "", /too long/);
    for (const s of [".alice", "alice-", "al ice", "al@ice", "ålice"]) {
      assert.match(usernameError(s) ?? "", /lowercase letters/, s);
    }
  });
});

describe("userStatus", () => {
  it("prefers Disabled, then the pending password change", () => {
    assert.equal(userStatus({ disabled: true, mustChangePassword: true }).label, "Disabled");
    assert.equal(userStatus({ disabled: false, mustChangePassword: true }).label, "Must change password");
    assert.equal(userStatus({ disabled: false, mustChangePassword: false }).label, "Active");
  });
});

describe("roles", () => {
  it("lists the four roles, by how much infrastructure they see", () =>
    assert.deepEqual(roles, ["admin", "operator", "viewer", "user"]));
  it("describes every role", () => {
    for (const r of roles) {
      assert.ok(roleDescription[r], r);
    }
    assert.match(roleDescription.user, /no kubectl/);
  });
  it("capitalizes a role for headings", () => {
    assert.equal(roleTitle("user"), "User");
    assert.equal(roleTitle(""), "");
  });
});
