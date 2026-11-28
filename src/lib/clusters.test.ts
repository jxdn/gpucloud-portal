import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { agentUninstallCommand, caCheckCommands, clusterNames, deleteConfirmed } from "./clusters.ts";

describe("deleteConfirmed", () => {
  it("needs the exact name", () => {
    assert.equal(deleteConfirmed("edge-1", "edge-1"), true);
    assert.equal(deleteConfirmed("  edge-1 ", "edge-1"), true);
    assert.equal(deleteConfirmed("edge", "edge-1"), false);
    assert.equal(deleteConfirmed("EDGE-1", "edge-1"), false);
    assert.equal(deleteConfirmed("", "edge-1"), false);
    assert.equal(deleteConfirmed("", ""), false);
  });
});

describe("commands", () => {
  it("uninstalls by the manifest label", () => {
    assert.match(agentUninstallCommand, /-l app\.kubernetes\.io\/name=hub-agent$/);
  });
  it("checks the file the install command expects", () => {
    assert.equal(caCheckCommands.linux, "sha256sum gpucloud-ca.pem");
    assert.equal(caCheckCommands.macos, "shasum -a 256 gpucloud-ca.pem");
  });
});

describe("clusterNames", () => {
  it("maps IDs to names", () => {
    const m = clusterNames([{ id: "c-1", name: "edge-1" }, { id: "c-2", name: "edge-2" }]);
    assert.equal(m.get("c-1"), "edge-1");
    assert.equal(m.get("c-3"), undefined);
    assert.equal(clusterNames(undefined).size, 0);
  });
});
