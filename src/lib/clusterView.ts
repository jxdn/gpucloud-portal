// The cluster view (CV-2): a cluster's resources and the pods running in it,
// from GET /clusters/{id}/resources and /workloads (admin and operator).
import { APIError } from "../api/client.ts";
import { CodeClusterNotConnected, type ClusterPod, type NodeResources, type ResourceTotals } from "../api/types.ts";

/** The namespace the hub's own workloads run in; a default install lets operators see only this one. */
export const hubWorkloadsNamespace = "hub-workloads";

export const metricsNote = "Live usage needs metrics-server";

/** A node with its amounts on the node itself, as the hub's JSON has them. */
export type FlatNode = Omit<NodeResources, "ResourceTotals"> & ResourceTotals;

/**
 * flatNode reads a node of ClusterResources. NodeResources embeds
 * ResourceTotals in Go, so the JSON is flat, but tygo generates it as a
 * nested `ResourceTotals` field. This accepts both shapes.
 */
export function flatNode(n: NodeResources): FlatNode {
  const { ResourceTotals: nested, ...rest } = n as NodeResources & Partial<ResourceTotals>;
  return nested ? { ...rest, ...nested } : (rest as FlatNode);
}

/** formatCores turns milli-cores into cores: 4000 → "4", 3500 → "3.5", 250 → "0.25". */
export function formatCores(milli: number): string {
  return trim(milli / 1000, 2);
}

const GiB = 1024 ** 3;

/** formatGiB turns bytes into GiB with one decimal: "15.6"; a small non-zero amount is "<0.1". */
export function formatGiB(bytes: number): string {
  if (bytes > 0 && bytes < GiB / 20) {
    return "<0.1";
  }
  return trim(bytes / GiB, 1);
}

function trim(v: number, digits: number): string {
  return String(Number(v.toFixed(digits)));
}

/** percent is part of whole as a whole number, or undefined when whole is 0. */
export function percent(part: number, whole: number): number | undefined {
  return whole > 0 ? Math.round((part / whole) * 100) : undefined;
}

/** formatAge is kubectl's AGE column: "45s", "12m", "3h", "5d"; "-" when unknown. */
export function formatAge(iso: string | undefined, now: number): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(t)) {
    return "-";
  }
  const secs = Math.max(0, Math.floor((now - t) / 1000));
  if (secs < 60) {
    return `${secs}s`;
  }
  const mins = Math.floor(secs / 60);
  if (mins < 60) {
    return `${mins}m`;
  }
  const hours = Math.floor(mins / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

/** podStatus is kubectl's STATUS column: the reason (CrashLoopBackOff, Terminating…) or the phase. */
export function podStatus(p: Pick<ClusterPod, "phase" | "reason">): string {
  return p.reason || p.phase;
}

export type StatusTone = "ok" | "warn" | "bad" | "muted";

/** statusTone colours a pod's status. */
export function statusTone(p: Pick<ClusterPod, "phase" | "reason">): StatusTone {
  const s = podStatus(p);
  if (s === "Running") {
    return "ok";
  }
  if (s === "Succeeded" || s === "Completed") {
    return "muted";
  }
  if (s === "Pending" || s === "Terminating" || s === "ContainerCreating" || s === "PodInitializing") {
    return "warn";
  }
  return "bad";
}

/** filterPods keeps the pods whose name contains `text` (case-insensitive). */
export function filterPods(pods: ClusterPod[], text: string): ClusterPod[] {
  const q = text.trim().toLowerCase();
  return q ? pods.filter((p) => p.name.toLowerCase().includes(q)) : pods;
}

/**
 * namespaceOptions is the filter's list: the response's namespaces, plus the
 * selected one when the hub didn't list it (so the select can show it).
 */
export function namespaceOptions(namespaces: string[] | undefined, selected: string): string[] {
  const list = namespaces ?? [];
  return selected && !list.includes(selected) ? [...list, selected].sort() : list;
}

export interface ViewError {
  message: string;
  /** For /workloads: the namespace to suggest, when the cluster's RBAC refused. */
  suggestNamespace?: string;
}

/**
 * viewError explains a failed /resources or /workloads call: the agent is
 * down (503), the cluster's own RBAC refused (403: operators may see only
 * hub-workloads by default), or the cluster failed (502).
 */
export function viewError(err: unknown, namespace?: string): ViewError {
  if (!(err instanceof APIError)) {
    return { message: err instanceof Error && err.message ? err.message : "Something went wrong." };
  }
  if (err.status === 503 || err.code === CodeClusterNotConnected) {
    return { message: "The agent is not connected, so the cluster can't be asked. This shows again once it reconnects." };
  }
  if (err.status === 403) {
    const message = `Your cluster role can't see this: ${err.message}`;
    if (namespace === undefined || namespace === hubWorkloadsNamespace) {
      return { message };
    }
    return { message, suggestNamespace: hubWorkloadsNamespace };
  }
  if (err.status === 502) {
    return { message: `The cluster didn't answer: ${err.message}` };
  }
  return { message: err.message };
}
