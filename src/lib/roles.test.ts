import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { can, canIn, type Feature } from "./roles.ts";

// The doc 10 §2 table, row by row, for the portal's features.
const table: Record<Feature, { admin: boolean; operator: boolean; viewer: boolean; user: boolean }> = {
  callInference: { admin: true, operator: true, viewer: true, user: true },
  self: { admin: true, operator: true, viewer: true, user: true },
  viewInfrastructure: { admin: true, operator: false, viewer: false, user: false },
  kubectl: { admin: true, operator: true, viewer: true, user: false },
  deployInference: { admin: true, operator: true, viewer: false, user: false },
  manageClusters: { admin: true, operator: false, viewer: false, user: false },
  webTerminal: { admin: true, operator: false, viewer: false, user: false },
  manageUsers: { admin: true, operator: false, viewer: false, user: false },
  allUsage: { admin: true, operator: false, viewer: false, user: false },
  auditEvents: { admin: true, operator: false, viewer: false, user: false },
  podOffers: { admin: true, operator: true, viewer: true, user: true },
  ownPods: { admin: true, operator: true, viewer: false, user: true },
  allPods: { admin: true, operator: false, viewer: false, user: false },
  podSettings: { admin: true, operator: false, viewer: false, user: false },
  billing: { admin: true, operator: true, viewer: false, user: true },
  allBilling: { admin: true, operator: false, viewer: false, user: false },
  managePrices: { admin: true, operator: false, viewer: false, user: false },
  manageExternal: { admin: true, operator: false, viewer: false, user: false },
  clusterView: { admin: true, operator: false, viewer: false, user: false },
  adminArea: { admin: true, operator: false, viewer: false, user: false },
};

describe("can (doc 10 §2: roles are not a ladder)", () => {
  for (const [feature, want] of Object.entries(table) as [Feature, Record<string, boolean>][]) {
    it(feature, () => {
      for (const [role, ok] of Object.entries(want)) {
        assert.equal(can(role, feature), ok, `${role} ${feature}`);
      }
    });
  }

  it("GPU pods by role (spec 13 §1.1)", () => {
    // A viewer sees offers but can't create pods and has no My pods.
    assert.deepEqual([can("viewer", "podOffers"), can("viewer", "ownPods")], [true, false]);
    // A user gets offers and their own pods, but no clusters.
    assert.deepEqual([can("user", "podOffers"), can("user", "ownPods"), can("user", "viewInfrastructure")], [true, true, false]);
    // Only an admin sees all pods and the cluster's pod settings.
    assert.deepEqual([can("admin", "allPods"), can("admin", "podSettings"), can("operator", "allPods")], [true, true, false]);
  });

  it("billing by role (spec 13 §10.1)", () => {
    // A viewer has no pods, so no Usage & cost; a user sees their own.
    assert.deepEqual([can("viewer", "billing"), can("user", "billing"), can("user", "allBilling")], [false, true, false]);
    // Only an admin filters by user, sets prices and billing codes.
    assert.deepEqual([can("admin", "allBilling"), can("admin", "managePrices"), can("operator", "managePrices")], [true, true, false]);
  });

  it("keeps infrastructure for admins (UX-1: admin to control, user to consume)", () => {
    assert.deepEqual(["admin", "operator", "viewer", "user"].map((r) => can(r, "viewInfrastructure")), [true, false, false, false]);
    // Operators keep deploying and kubectl on the user side.
    assert.deepEqual([can("operator", "deployInference"), can("operator", "kubectl"), can("viewer", "kubectl")], [true, true, true]);
  });

  it("gives an unknown or missing role nothing", () => {
    for (const feature of Object.keys(table) as Feature[]) {
      assert.equal(can(undefined, feature), false, feature);
      assert.equal(can("", feature), false, feature);
      assert.equal(can("superuser", feature), false, feature);
    }
  });
});

describe("canIn (UX-1)", () => {
  it("gives an admin the consumer view on the user side", () => {
    for (const f of ["viewInfrastructure", "manageExternal", "allBilling", "allUsage", "allPods", "adminArea"] as Feature[]) {
      assert.equal(canIn("admin", f, "user"), false, f);
      assert.equal(canIn("admin", f, "admin"), true, f);
    }
  });
  it("keeps the user-side features on both sides", () => {
    for (const f of ["callInference", "self", "ownPods", "billing", "deployInference", "kubectl"] as Feature[]) {
      assert.equal(canIn("admin", f, "user"), true, f);
      assert.equal(canIn("admin", f, "admin"), true, f);
    }
  });
  it("never widens a role", () => {
    assert.equal(canIn("operator", "viewInfrastructure", "admin"), false);
    assert.equal(canIn("user", "deployInference", "user"), false);
  });
});
