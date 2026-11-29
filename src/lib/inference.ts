import { PhaseDeleting, type InferenceEndpoint, type InferenceEndpointSummary } from "../api/types.ts";

// Small helpers for the inference pages.

/**
 * AnyEndpoint is what GET /api/v1/inference(/{id}) returns: the full
 * endpoint to roles that see the infrastructure, the summary (no cluster,
 * runtime or sizing) to a user (doc 10 §2).
 */
export type AnyEndpoint = InferenceEndpoint | InferenceEndpointSummary;

/** isFullEndpoint tells the full endpoint from the summary by its shape, not by the role. */
export function isFullEndpoint(e: AnyEndpoint): e is InferenceEndpoint {
  return "clusterId" in e;
}

/**
 * endpointCounts counts each cluster's endpoints for the clusters list,
 * leaving out those being deleted.
 */
export function endpointCounts(endpoints: readonly AnyEndpoint[] | undefined): Map<string, number> {
  const counts = new Map<string, number>();
  for (const e of endpoints ?? []) {
    if (isFullEndpoint(e) && e.phase !== PhaseDeleting) {
      counts.set(e.clusterId, (counts.get(e.clusterId) ?? 0) + 1);
    }
  }
  return counts;
}

/** deleteEndpointConfirmed reports whether the typed text matches the endpoint name. */
export function deleteEndpointConfirmed(typed: string, name: string): boolean {
  return name !== "" && typed.trim() === name;
}

/** deployPath is the deploy form, prefilled with a cluster when one is given. */
export function deployPath(clusterId?: string): string {
  return clusterId ? `/inference/new?${new URLSearchParams({ clusterId })}` : "/inference/new";
}
