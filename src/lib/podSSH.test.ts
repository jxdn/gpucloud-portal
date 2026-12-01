import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loginUser, reservedPortError, sshBox, sshCommand, sshCommands, sshNotes } from "./podSSH.ts";

const pod = { ownerId: "u-ann", phase: "Running", template: "jupyter-pytorch" };

describe("sshBox", () => {
  it("shows to the owner when the hub has SSH", () => {
    assert.deepEqual(sshBox(pod, "u-ann", true), { show: true, muted: false });
  });
  it("is muted while the pod isn't Running", () => {
    assert.deepEqual(sshBox({ ...pod, phase: "Stopped" }, "u-ann", true), { show: true, muted: true, reason: "Start the pod to connect" });
  });
  it("hides from an admin on another user's pod, when SSH is off, or while the status loads", () => {
    assert.equal(sshBox(pod, "u-admin", true).show, false);
    assert.equal(sshBox(pod, undefined, true).show, false);
    assert.equal(sshBox(pod, "u-ann", false).show, false);
    assert.equal(sshBox(pod, "u-ann", undefined).show, false);
  });
});

describe("loginUser", () => {
  const templates = [
    { id: "jupyter-pytorch", user: "jovyan" },
    { id: "custom", user: "" },
  ];
  it("takes the template's user", () => {
    assert.equal(loginUser(pod, templates), "jovyan");
  });
  it("is undefined for a custom image or an unknown template", () => {
    assert.equal(loginUser({ template: "custom" }, templates), undefined);
    assert.equal(loginUser({ template: "gone" }, templates), undefined);
    assert.equal(loginUser(pod, undefined), undefined);
  });
});

describe("sshCommands", () => {
  it("are the exact lines for a template pod", () => {
    assert.deepEqual(sshCommands("my-pod", "jovyan"), [
      "hubctl pod ssh my-pod",
      "hubctl pod ssh-config my-pod >> ~/.ssh/config",
      "hubctl pod cp ./data my-pod:/workspace/",
      "hubctl pod cp my-pod:/workspace/results ./results",
    ]);
    assert.equal(sshCommand("my-pod", "root"), "hubctl pod ssh my-pod");
  });
  it("add a --user placeholder for a custom image", () => {
    assert.deepEqual(sshCommands("my-pod").slice(0, 2), [
      "hubctl pod ssh my-pod --user <user>",
      "hubctl pod ssh-config my-pod --user <user> >> ~/.ssh/config",
    ]);
  });
  it("hold no secrets", () => {
    for (const line of [...sshCommands("my-pod", "jovyan"), ...sshNotes("my-pod")]) {
      assert.doesNotMatch(line, /token|ticket|hub_pat_|https?:/i);
    }
  });
  it("name the ssh-config Host by pod ID", () => {
    assert.match(sshNotes("my-pod")[1], /host hubctl-my-pod /);
  });
});

describe("reservedPortError", () => {
  it("refuses 2222 only", () => {
    assert.equal(reservedPortError(2222), "port 2222 is reserved for SSH");
    assert.equal(reservedPortError(22), undefined);
  });
});
