// Web shell protocol (spec 09 §10 step 5, hub internal/shell) and the
// messages the Terminal tab shows. GPU pod exec (spec 13 §5.5) speaks the same
// frames at /api/v1/pods/{id}/exec. Pure functions, unit tested.
import {
  CodeClusterNotConnected,
  CodeCSRF,
  CodeForbidden,
  CodeNotFound,
  CodePasswordChangeRequired,
  CodePodNotRunning,
  CodeRateLimited,
  CodeTooManySessions,
} from "../api/types.ts";

/** ShellTarget is what a terminal is attached to: a cluster's kubectl shell or a GPU pod. */
export type ShellTarget = "cluster" | "pod";

type Loc = { protocol: string; host: string };

/**
 * wsURL is the WebSocket URL for a same-origin path: wss under https, ws only
 * for http://localhost in `npm run dev`. The browser sends the session cookie
 * and Origin; the hub checks both.
 */
export function wsURL(loc: Loc, path: string): string {
  const scheme = loc.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${loc.host}${path}`;
}

/** shellPath is the same-origin path of a cluster's web shell WebSocket. */
export function shellPath(clusterId: string): string {
  return `/api/v1/clusters/${encodeURIComponent(clusterId)}/shell`;
}

/** shellURL is the WebSocket URL for a cluster's shell on the page's own origin. */
export function shellURL(loc: Loc, clusterId: string): string {
  return wsURL(loc, shellPath(clusterId));
}

/** podExecPath is the same-origin path of a GPU pod's terminal WebSocket. */
export function podExecPath(podId: string): string {
  return `/api/v1/pods/${encodeURIComponent(podId)}/exec`;
}

/** podExecURL is the WebSocket URL for a pod's terminal on the page's own origin. */
export function podExecURL(loc: Loc, podId: string): string {
  return wsURL(loc, podExecPath(podId));
}

// The hub ignores sizes outside 1..1000 (internal/shell maxTermSize).
const maxTermSize = 1000;

function clampSize(n: number): number {
  if (!Number.isFinite(n)) {
    return 1;
  }
  return Math.min(maxTermSize, Math.max(1, Math.floor(n)));
}

/** encodeResize builds the text frame `{"type":"resize","cols":N,"rows":N}`. */
export function encodeResize(cols: number, rows: number): string {
  return JSON.stringify({ type: "resize", cols: clampSize(cols), rows: clampSize(rows) });
}

/**
 * ControlMessage is a hub → browser text frame. Only "ready" exists today:
 * `{"type":"ready","cluster":"<name>"}` from a cluster shell,
 * `{"type":"ready","pod":"<name>"}` from pod exec. `name` is either.
 */
export type ControlMessage = { type: "ready"; name: string };

/**
 * parseControl decodes a hub → browser text frame. Unknown or malformed
 * frames return undefined and are ignored, so a newer hub keeps working.
 */
export function parseControl(text: string): ControlMessage | undefined {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!v || typeof v !== "object") {
    return undefined;
  }
  const { type, cluster, pod } = v as { type?: unknown; cluster?: unknown; pod?: unknown };
  if (type === "ready") {
    const name = typeof pod === "string" ? pod : typeof cluster === "string" ? cluster : "";
    return { type: "ready", name };
  }
  return undefined;
}

/** CloseInfo is what the Terminal tab shows after the WebSocket closed. */
export interface CloseInfo {
  title: string;
  detail?: string;
  /**
   * probe: the upgrade itself failed (the browser hides the HTTP status), so
   * the tab asks the hub with a plain GET to find out why.
   */
  probe?: boolean;
}

// WebSocket close codes (RFC 6455 §7.4.1).
const closeNormal = 1000;
const closeGoingAway = 1001;
const closeAbnormal = 1006;
const closeTooBig = 1009;
const closeInternal = 1011;

/**
 * closeInfo explains a WebSocket close. `ready` says whether the hub's ready
 * frame arrived, i.e. whether a shell was running.
 *
 * The hub closes with 1000 when the shell exits (or the browser left), 1001
 * for the idle timeout, the session time limit and a hub shutdown, 1011 on an
 * error, and puts the reason in the close frame (internal/shell Reason).
 */
export function closeInfo(code: number, reason: string, ready: boolean, target: ShellTarget = "cluster"): CloseInfo {
  const detail = reason.trim() || undefined;
  if (!ready && code === closeAbnormal) {
    return { title: openFailed[target], probe: true };
  }
  switch (code) {
    case closeNormal:
      // "shell exited" would only repeat the title.
      return { title: "The shell exited", detail: detail === "shell exited" ? undefined : detail };
    case closeGoingAway:
      if (detail === "idle timeout") {
        return { title: "Closed after being idle", detail: "No input for too long (HUB_SHELL_IDLE_TIMEOUT)." };
      }
      if (detail === "session time limit reached") {
        return {
          title: "Session time limit reached",
          detail: target === "pod" ? "Reconnect to start a new session." : "Web shells last at most one hour.",
        };
      }
      if (detail === "hub shutting down") {
        return { title: "The hub is restarting", detail: "Reconnect in a moment." };
      }
      return { title: "Closed by the hub", detail };
    case closeTooBig:
      return { title: "Input too large", detail: "Paste less text at once (64 KiB at most)." };
    case closeInternal:
      return { title: "The web shell failed", detail };
    case closeAbnormal:
      return { title: "Connection lost", detail: "The network or a proxy dropped the connection." };
    default:
      return { title: `Disconnected (code ${code})`, detail };
  }
}

/**
 * probeInfo explains why the hub refused the upgrade, from the status and
 * code of a plain GET to the shell path. The hub checks, in order: sign-in,
 * Origin, forced password change, admin role, the cluster, its tunnel; then
 * a plain GET gets 426, which means the hub would have accepted a WebSocket
 * at that moment. The session limit (429) is only checked for real upgrades,
 * so 426 most likely means it was hit.
 */
export function probeInfo(
  status: number,
  code: string | undefined,
  message: string,
  target: ShellTarget = "cluster",
): CloseInfo {
  return target === "pod" ? podProbeInfo(status, code, message) : clusterProbeInfo(status, code, message);
}

const openFailed: Record<ShellTarget, string> = {
  cluster: "Could not open the shell",
  pod: "Could not open the terminal",
};

function commonProbe(status: number, code: string | undefined): string | undefined {
  switch (true) {
    case status === 401:
      return "Your session has expired. Sign in again.";
    case status === 403 && code === CodePasswordChangeRequired:
      return "Change your password first.";
    case status === 403 && code === CodeCSRF:
      return "The hub rejected this page's origin. Open the portal at the hub's public URL.";
  }
  return undefined;
}

/**
 * podProbeInfo: the hub checks sign-in, Origin, the pod (404 for anyone who
 * is neither the owner nor an admin), that it is Running (409
 * pod_not_running), the cluster's tunnel (503), the session limit (429
 * too_many_sessions with Retry-After, HUB_POD_EXEC_MAX_SESSIONS); a plain GET
 * then gets 426.
 */
function podProbeInfo(status: number, code: string | undefined, message: string): CloseInfo {
  const title = openFailed.pod;
  const common = commonProbe(status, code);
  if (common) {
    return { title, detail: common };
  }
  switch (true) {
    case status === 403:
      return { title, detail: "You can't open a terminal on this pod." };
    case status === 404 || code === CodeNotFound:
      return { title, detail: "This pod no longer exists." };
    case code === CodePodNotRunning || status === 409:
      return { title, detail: "The pod is not running. Start it to open a terminal." };
    case status === 503 || code === CodeClusterNotConnected:
      return { title, detail: "The pod's cluster is not connected to the hub. Try again once it reconnects." };
    case code === CodeTooManySessions || status === 429 || code === CodeRateLimited:
      return { title, detail: "Too many pod terminals are open on the hub (HUB_POD_EXEC_MAX_SESSIONS). Close one and try again." };
    case status === 426:
      return {
        title,
        detail:
          "The hub refused the WebSocket. Usually too many pod terminals are open (HUB_POD_EXEC_MAX_SESSIONS): close " +
          "one and try again. A proxy that blocks WebSockets has the same effect.",
      };
    default:
      return { title, detail: message || `HTTP ${status}` };
  }
}

function clusterProbeInfo(status: number, code: string | undefined, message: string): CloseInfo {
  const title = openFailed.cluster;
  const common = commonProbe(status, code);
  if (common) {
    return { title, detail: common };
  }
  switch (true) {
    case status === 403 && code === CodeForbidden:
      return { title, detail: "Only administrators can open the web shell." };
    case status === 404 || code === CodeNotFound:
      return { title, detail: "This cluster no longer exists." };
    case status === 503 || code === CodeClusterNotConnected:
      return { title, detail: "The cluster's agent is not connected to the hub." };
    case status === 429 || code === CodeRateLimited:
      return { title, detail: "Too many web shells are open. Close one and try again." };
    case status === 426:
      return {
        title,
        detail:
          "The hub refused the WebSocket. Usually too many web shells are open (HUB_SHELL_MAX_SESSIONS): close one and " +
          "try again. A proxy that blocks WebSockets has the same effect.",
      };
    default:
      return { title, detail: message || `HTTP ${status}` };
  }
}
