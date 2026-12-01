import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { homePath, navFor } from "./nav.ts";

function links(role: string | undefined, pods = false): string[] {
  return navFor(role, { pods }).flatMap((s) => s.items.map((i) => i.to));
}

describe("navFor (doc 10 §2: roles are not a ladder)", () => {
  it("shows a user only what they use", () => {
    assert.deepEqual(links("user"), ["/inference", "/usage", "/settings/tokens"]);
  });

  it("shows a viewer and an operator the infrastructure but not Users", () => {
    const want = ["/clusters", "/inference", "/usage", "/events", "/settings/tokens"];
    assert.deepEqual(links("viewer"), want);
    assert.deepEqual(links("operator"), want);
  });

  it("adds Users for admins", () => {
    assert.deepEqual(links("admin"), ["/clusters", "/inference", "/usage", "/events", "/settings/tokens", "/admin/users"]);
  });

  it("hides the GPU pods section until the flag is on", () => {
    assert.ok(!links("user").includes("/offers"));
    assert.deepEqual(links("user", true), ["/inference", "/usage", "/offers", "/pods", "/billing", "/settings/tokens"]);
    assert.ok(links("admin", true).includes("/admin/billing"));
    assert.ok(!links("admin", false).includes("/admin/billing"));
    assert.ok(!links("viewer", true).includes("/billing"));
    // Viewers see the offers but have no pods of their own (doc 10 §2).
    assert.ok(links("viewer", true).includes("/offers"));
    assert.ok(!links("viewer", true).includes("/pods"));
    assert.deepEqual(
      navFor("user", { pods: true }).map((s) => s.title),
      [undefined, "GPU pods", "Settings"],
    );
  });

  it("drops sections with no visible link", () => {
    assert.deepEqual(navFor("user", { pods: false }).map((s) => s.title), [undefined, "Settings"]);
    assert.deepEqual(navFor(undefined, { pods: true }), []);
  });
});

describe("homePath", () => {
  it("starts users on Inference, the others on Clusters", () => {
    assert.equal(homePath("user"), "/inference");
    assert.equal(homePath("viewer"), "/clusters");
    assert.equal(homePath("admin"), "/clusters");
    assert.equal(homePath(undefined), "/inference");
  });
});
