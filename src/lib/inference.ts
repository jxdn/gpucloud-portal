import { PhaseDeleting } from "../api/types.ts";

// Small helpers for the inference pages.

/**
 * endpointCounts counts each cluster's endpoints for the clusters list,
 * leaving out those being deleted.
 */
export function endpointCounts(
  endpoints: readonly { clusterId: string; phase: string }[] | undefined,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const e of endpoints ?? []) {
    if (e.phase !== PhaseDeleting) {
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
