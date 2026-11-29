import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { can, type Feature } from "./roles.ts";

// The doc 10 §2 table, row by row, for the portal's features.
const table: Record<Feature, { admin: boolean; operator: boolean; viewer: boolean; user: boolean }> = {
  callInference: { admin: true, operator: true, viewer: true, user: true },
  self: { admin: true, operator: true, viewer: true, user: true },
  viewInfrastructure: { admin: true, operator: true, viewer: true, user: false },
  kubectl: { admin: true, operator: true, viewer: true, user: false },
  deployInference: { admin: true, operator: true, viewer: false, user: false },
  manageClusters: { admin: true, operator: false, viewer: false, user: false },
  webTerminal: { admin: true, operator: false, viewer: false, user: false },
  manageUsers: { admin: true, operator: false, viewer: false, user: false },
  allUsage: { admin: true, operator: false, viewer: false, user: false },
  auditEvents: { admin: true, operator: false, viewer: false, user: false },
  podOffers: { admin: true, operator: true, viewer: true, user: true },
  ownPods: { admin: true, operator: true, viewer: false, user: true },
};

describe("can (doc 10 §2: roles are not a ladder)", () => {
  for (const [feature, want] of Object.entries(table) as [Feature, Record<string, boolean>][]) {
    it(feature, () => {
      for (const [role, ok] of Object.entries(want)) {
        assert.equal(can(role, feature), ok, `${role} ${feature}`);
      }
    });
  }

  it("a user sees less infrastructure than a viewer", () => {
    assert.equal(can("viewer", "viewInfrastructure"), true);
    assert.equal(can("user", "viewInfrastructure"), false);
  });

  it("gives an unknown or missing role nothing", () => {
    for (const feature of Object.keys(table) as Feature[]) {
      assert.equal(can(undefined, feature), false, feature);
      assert.equal(can("", feature), false, feature);
      assert.equal(can("superuser", feature), false, feature);
    }
  });
});
