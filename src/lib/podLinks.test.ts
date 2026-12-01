import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { APIError } from "../api/client.ts";
import { linkErrorMessage, linksHelpURL, openButtons, openPodLink, portLabel, usesKeep, type LinkTab } from "./podLinks.ts";

const pod = { ownerId: "u-ann", phase: "Running", ports: [{ port: 8888, name: "jupyter" }] };

describe("openButtons", () => {
  it("shows them to the owner, enabled while Running", () => {
    assert.deepEqual(openButtons(pod, "u-ann", true), { show: true, enabled: true });
    assert.deepEqual(openButtons({ ...pod, phase: "Stopped" }, "u-ann", true), {
      show: true,
      enabled: false,
      reason: "Start the pod to open it",
    });
  });
  it("hides them from an admin on another user's pod, without ports, or once links are off", () => {
    assert.equal(openButtons(pod, "u-admin", true).show, false);
    assert.equal(openButtons(pod, undefined, true).show, false);
    assert.equal(openButtons({ ...pod, ports: [] }, "u-ann", true).show, false);
  });
  it("follows pods.linksEnabled, hidden while the status loads", () => {
    assert.equal(openButtons(pod, "u-ann", false).show, false);
    assert.equal(openButtons(pod, "u-ann", undefined).show, false);
  });
  it("still hides them after a links_disabled answer (stale status)", () => {
    assert.equal(openButtons(pod, "u-ann", true, true).show, false);
  });
  it("builds the help URL from linksBaseUrl", () => {
    assert.equal(linksHelpURL("https://hub.example:8445/"), "https://hub.example:8445/p/…");
    assert.equal(linksHelpURL(undefined), undefined);
  });
  it("labels ports", () => {
    assert.equal(portLabel({ port: 8888, name: "jupyter" }), "jupyter");
    assert.equal(portLabel({ port: 6006 }), "6006");
  });
});

describe("linkErrorMessage", () => {
  it("explains the hub's answers", () => {
    assert.match(linkErrorMessage(new APIError(404, "x", "links_disabled")), /not enabled on this hub.*port-forward/);
    assert.equal(linkErrorMessage(new APIError(403, "forbidden", "forbidden")), "Only the pod's owner can open it in the browser.");
    assert.equal(linkErrorMessage(new APIError(409, "x", "pod_not_running")), "Start the pod first.");
    assert.equal(linkErrorMessage(new APIError(400, "port: 9000 is not a declared port", "validation")), "port: 9000 is not a declared port");
    assert.equal(linkErrorMessage(new APIError(404, "pod not found", "not_found")), "This pod no longer exists.");
  });
});

function fakeTab() {
  const t = { opener: {} as unknown, went: [] as string[], closed: false };
  const tab: LinkTab = {
    get opener() {
      return t.opener;
    },
    set opener(v) {
      t.opener = v;
    },
    location: { replace: (u: string) => void t.went.push(u) },
    close: () => void (t.closed = true),
  };
  return { t, tab };
}

describe("openPodLink", () => {
  it("opens the tab before the request, then navigates it", async () => {
    const order: string[] = [];
    const { t, tab } = fakeTab();
    const r = await openPodLink({
      openTab: () => (order.push("open"), tab),
      createLink: async () => (order.push("post"), { url: "https://hub:8444/p/ticket-secret", expiresAt: "" }),
    });
    assert.deepEqual(order, ["open", "post"]);
    assert.deepEqual(r, { ok: true });
    assert.deepEqual(t.went, ["https://hub:8444/p/ticket-secret"]);
    assert.equal(t.opener, null);
    // The URL is not handed back to the page.
    assert.ok(!JSON.stringify(r).includes("ticket"));
  });

  it("closes the tab on an error", async () => {
    const { t, tab } = fakeTab();
    const err = new APIError(409, "x", "pod_not_running");
    const r = await openPodLink({ openTab: () => tab, createLink: () => Promise.reject(err) });
    assert.deepEqual(r, { ok: false, error: err });
    assert.equal(t.closed, true);
    assert.deepEqual(t.went, []);
  });

  it("asks for nothing when the popup is blocked", async () => {
    let posted = false;
    const r = await openPodLink({ openTab: () => null, createLink: async () => ((posted = true), { url: "x", expiresAt: "" }) });
    assert.equal(r.ok, false);
    assert.equal(!r.ok && r.popupBlocked, true);
    assert.equal(posted, false);
  });
});

describe("usesKeep", () => {
  it("finds a keep port", () => {
    assert.equal(usesKeep([{ pathMode: "keep" }, {}]), true);
    assert.equal(usesKeep([{ pathMode: "" }, { pathMode: "strip" }]), false);
    assert.equal(usesKeep(undefined), false);
  });
});
