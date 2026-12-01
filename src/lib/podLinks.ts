// Browser links to a GPU pod's web apps (spec 13 §10.2). The hub answers
// POST /api/v1/pods/{id}/links with a one-time ticket URL valid for 60 s:
// a credential, so it only ever goes to the new tab's location, never into
// the page, the clipboard or a log.
import { APIError } from "../api/client.ts";
import { CodeLinksDisabled, CodePodNotRunning, PathKeep, PodRunning, type Pod, type PodLink, type PodPort } from "../api/types.ts";

/** OpenButtons says whether a pod shows Open buttons, and whether they work now. */
export interface OpenButtons {
  show: boolean;
  enabled: boolean;
  /** Why they are disabled (a tooltip). */
  reason?: string;
}

/**
 * openButtons: only when the hub has links (`/system/status` pods.linksEnabled;
 * undefined while it loads, so nothing flickers), only the owner (an admin
 * looking at another user's pod uses port-forward), only for declared ports,
 * and enabled only while the pod is Running. `linksDisabled` is the fallback
 * for a stale status: the hub answered links_disabled to a click.
 */
export function openButtons(
  pod: Pick<Pod, "ownerId" | "phase" | "ports">,
  meId: string | undefined,
  linksEnabled: boolean | undefined,
  linksDisabled = false,
): OpenButtons {
  if (!linksEnabled || linksDisabled || !meId || pod.ownerId !== meId || (pod.ports ?? []).length === 0) {
    return { show: false, enabled: false };
  }
  return pod.phase === PodRunning ? { show: true, enabled: true } : { show: true, enabled: false, reason: "Start the pod to open it" };
}

/** portLabel is a port's name, or its number. */
export function portLabel(p: Pick<PodPort, "port" | "name">): string {
  return p.name || String(p.port);
}

/** linksHelpURL is where Open sends the tab, for the help text: `<linksBaseUrl>/p/…`. */
export function linksHelpURL(linksBaseUrl: string | undefined): string | undefined {
  return linksBaseUrl ? `${linksBaseUrl.replace(/\/+$/, "")}/p/…` : undefined;
}

export const linksDisabledMessage = "Browser links are not enabled on this hub. Use `hubctl pod port-forward`.";
export const popupBlockedMessage = "Your browser blocked the new tab. Allow pop-ups for this site and try again.";

/** isLinksDisabled reports the hub's 404 links_disabled. */
export function isLinksDisabled(err: unknown): boolean {
  return err instanceof APIError && err.code === CodeLinksDisabled;
}

/** linkErrorMessage explains a failed POST /pods/{id}/links (spec 13 §10.2). */
export function linkErrorMessage(err: unknown): string {
  if (err instanceof APIError) {
    if (err.code === CodeLinksDisabled) {
      return linksDisabledMessage;
    }
    if (err.status === 403) {
      return "Only the pod's owner can open it in the browser.";
    }
    if (err.status === 409 || err.code === CodePodNotRunning) {
      return "Start the pod first.";
    }
    if (err.status === 404) {
      return "This pod no longer exists.";
    }
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "Could not open the pod.";
}

/** A tab opened before the request: only what the flow needs. */
export interface LinkTab {
  opener: unknown;
  location: { replace(url: string): void };
  close(): void;
}

/**
 * openPodLink opens a blank tab synchronously (so popup blockers allow it,
 * as the click's own action), then asks the hub for a link and sends the tab
 * there. On an error the tab is closed. The URL is never returned.
 */
export async function openPodLink(deps: {
  openTab: () => LinkTab | null;
  createLink: () => Promise<PodLink>;
}): Promise<{ ok: true } | { ok: false; error: unknown; popupBlocked?: boolean }> {
  const tab = deps.openTab();
  if (!tab) {
    return { ok: false, error: new Error(popupBlockedMessage), popupBlocked: true };
  }
  try {
    const link = await deps.createLink();
    // The app's page gets no handle on the portal (noopener after the fact).
    tab.opener = null;
    tab.location.replace(link.url);
    return { ok: true };
  } catch (error) {
    tab.close();
    return { ok: false, error };
  }
}

/** pathModeChoices are the create form's Path select (spec 13 §10.2). */
export const pathModeChoices = [
  { value: "", label: "Strip prefix" },
  { value: PathKeep, label: "Keep prefix (/p/<pod>/<port>/)" },
];

/** usesKeep reports whether any port keeps the prefix (hubctl can't set path modes yet). */
export function usesKeep(ports: Pick<PodPort, "pathMode">[] | undefined): boolean {
  return (ports ?? []).some((p) => p.pathMode === PathKeep);
}
