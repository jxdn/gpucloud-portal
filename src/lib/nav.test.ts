import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { areaOf, areaPath, areaSwitch, homePath, legacyAdminPath, navFor, userHomePath } from "./nav.ts";
import type { Area } from "./roles.ts";

function links(role: string | undefined, pods = false, area: Area = "user"): string[] {
  return navFor(role, { pods }, area).flatMap((s) => s.items.map((i) => i.to));
}

describe("navFor, user side (UX-1: user to consume)", () => {
  it("is the same consumer menu for every role that may use it, admins included", () => {
    const want = ["/inference", "/usage", "/settings/tokens"];
    for (const role of ["admin", "operator", "viewer", "user"]) {
      assert.deepEqual(links(role), want, role);
    }
  });

  it("adds GPU pods with the flag; viewers get offers but no pods", () => {
    assert.deepEqual(links("user", true), ["/offers", "/pods", "/billing", "/inference", "/usage", "/settings/tokens"]);
    assert.deepEqual(links("admin", true), links("user", true));
    assert.deepEqual(links("viewer", true), ["/offers", "/inference", "/usage", "/settings/tokens"]);
  });

  it("never shows an admin link on the user side", () => {
    assert.ok(!links("admin", true).some((l) => l.startsWith("/admin") || l === "/clusters" || l === "/events"));
  });

  it("drops sections with no visible link", () => {
    assert.deepEqual(navFor("user", { pods: false }).map((s) => s.title), ["Inference", "Settings"]);
    assert.deepEqual(navFor(undefined, { pods: true }), []);
  });
});

describe("navFor, Admin area (UX-1: admin to control)", () => {
  it("shows admins the platform, people and billing", () => {
    assert.deepEqual(links("admin", true, "admin"), [
      "/admin/clusters",
      "/admin/inference",
      "/admin/pods",
      "/admin/events",
      "/admin/users",
      "/admin/usage",
      "/admin/billing/usage",
      "/admin/billing",
    ]);
    assert.deepEqual(links("admin", false, "admin"), ["/admin/clusters", "/admin/inference", "/admin/events", "/admin/users", "/admin/usage"]);
  });

  it("is empty for everyone else", () => {
    for (const role of ["operator", "viewer", "user", undefined]) {
      assert.deepEqual(links(role, true, "admin"), [], String(role));
    }
  });
});

describe("start pages", () => {
  it("starts admins in the Admin area, others on their pods, offers or inference", () => {
    assert.equal(homePath("admin", { pods: true }), "/admin/clusters");
    assert.equal(homePath("operator", { pods: true }), "/pods");
    assert.equal(homePath("user", { pods: true }), "/pods");
    assert.equal(homePath("viewer", { pods: true }), "/offers");
    assert.equal(homePath("user", { pods: false }), "/inference");
    assert.equal(homePath(undefined, { pods: true }), "/inference");
    assert.equal(userHomePath("admin", { pods: true }), "/pods");
  });
});

describe("areaSwitch", () => {
  it("lets admins switch sides", () => {
    assert.deepEqual(areaSwitch("admin", "user", { pods: true }), { to: "/admin/clusters", label: "Admin" });
    assert.deepEqual(areaSwitch("admin", "admin", { pods: true }), { to: "/pods", label: "Back to console" });
  });
  it("is never shown to non-admins", () => {
    for (const role of ["operator", "viewer", "user", undefined]) {
      assert.equal(areaSwitch(role, "user", { pods: true }), undefined);
      assert.equal(areaSwitch(role, "admin", { pods: true }), undefined);
    }
  });
});

describe("addresses", () => {
  it("tells the areas apart", () => {
    assert.deepEqual(["/admin", "/admin/clusters/c-1", "/administrator", "/", "/pods"].map(areaOf), ["admin", "admin", "user", "user", "user"]);
  });
  it("keeps shared pages in the Admin area", () => {
    assert.equal(areaPath("admin", "/inference/e-1"), "/admin/inference/e-1");
    assert.equal(areaPath("admin", "/inference?clusterId=c-1"), "/admin/inference?clusterId=c-1");
    assert.equal(areaPath("admin", "/pods/p-1"), "/admin/pods/p-1");
    assert.equal(areaPath("admin", "/usage"), "/admin/usage");
    assert.equal(areaPath("admin", "/offers"), "/offers");
    assert.equal(areaPath("admin", "/inferences"), "/inferences");
    assert.equal(areaPath("user", "/inference/e-1"), "/inference/e-1");
  });
  it("moves old admin addresses into /admin", () => {
    assert.equal(legacyAdminPath("/clusters", ""), "/admin/clusters");
    assert.equal(legacyAdminPath("/clusters/c-1", "?tab=workloads&ns=a"), "/admin/clusters/c-1?tab=workloads&ns=a");
    assert.equal(legacyAdminPath("/events", "?type=x"), "/admin/events?type=x");
  });
});
