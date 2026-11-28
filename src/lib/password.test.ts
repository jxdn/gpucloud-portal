import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { maxPasswordLen, newPasswordErrors, runeCount } from "./password.ts";

const ok = { username: "alice", current: "old-password-1", next: "correct horse battery", confirm: "correct horse battery" };

describe("newPasswordErrors", () => {
  it("accepts a valid change", () => {
    assert.deepEqual(newPasswordErrors(ok), {});
  });

  it("requires the current password", () => {
    assert.equal(newPasswordErrors({ ...ok, current: "" }).current, "Enter your current password");
  });

  it("enforces 12 to 128 characters, counted like the hub", () => {
    assert.match(newPasswordErrors({ ...ok, next: "short", confirm: "short" }).next ?? "", /at least 12 .*5 so far/);
    assert.equal(newPasswordErrors({ ...ok, next: "a".repeat(12), confirm: "a".repeat(12) }).next, undefined);
    const long = "a".repeat(maxPasswordLen + 1);
    assert.match(newPasswordErrors({ ...ok, next: long, confirm: long }).next ?? "", /at most 128/);
    // 12 emoji are 24 UTF-16 units but 12 characters: allowed. 11 are not.
    const emoji = "🔑".repeat(11);
    assert.equal(runeCount(emoji), 11);
    assert.match(newPasswordErrors({ ...ok, next: emoji, confirm: emoji }).next ?? "", /at least 12/);
  });

  it("rejects the username, ignoring case and spaces", () => {
    const f = { ...ok, username: "averylongname", next: " AVeryLongName ", confirm: " AVeryLongName " };
    assert.equal(newPasswordErrors(f).next, "The password must not be your username");
  });

  it("rejects reusing the current password", () => {
    const f = { ...ok, current: ok.next };
    assert.match(newPasswordErrors(f).next ?? "", /different/);
  });

  it("checks the confirmation only once the new password is fine", () => {
    assert.equal(newPasswordErrors({ ...ok, confirm: "something else" }).confirm, "The passwords don't match");
    assert.equal(newPasswordErrors({ ...ok, next: "short", confirm: "x" }).confirm, undefined);
  });
});
