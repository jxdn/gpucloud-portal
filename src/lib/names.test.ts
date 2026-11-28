import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValidName, nameError } from "./names.ts";

describe("isValidName (mirrors api.ValidName)", () => {
  const valid = ["a", "0", "edge-1", "a-b-c", "x".repeat(32), "1abc", "a1"];
  const invalid = ["", "-a", "a-", "Edge", "edge_1", "edge.1", "a b", "x".repeat(33), "é", "a\n"];

  for (const s of valid) {
    it(`accepts ${JSON.stringify(s)}`, () => assert.equal(isValidName(s), true));
  }
  for (const s of invalid) {
    it(`rejects ${JSON.stringify(s)}`, () => assert.equal(isValidName(s), false));
  }
});

describe("nameError", () => {
  it("is undefined for a valid name", () => {
    assert.equal(nameError("edge-1"), undefined);
  });
  it("asks for a name when empty", () => {
    assert.equal(nameError(""), "Name is required");
  });
  it("explains the length limit", () => {
    assert.match(nameError("x".repeat(40)) ?? "", /too long \(40 characters, at most 32\)/);
  });
  it("explains lowercase", () => {
    assert.equal(nameError("Edge"), "Use lowercase letters only");
  });
  it("falls back to the hub's rule", () => {
    assert.match(nameError("edge_1") ?? "", /lowercase letters, digits or '-'/);
    assert.match(nameError("-edge") ?? "", /starting and ending/);
  });
});
