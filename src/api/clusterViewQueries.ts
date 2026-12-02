// TanStack Query hooks for the cluster view (CV-1/CV-2): resources and pods.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { APIError, api } from "@/api/client";
import { clusterResourcesPath, clusterWorkloadsPath } from "@/api/paths";
import type { ClusterPodList, ClusterResources } from "@/api/types";
import { clusterViewRefetchMs } from "@/lib/polling";

export const clusterViewKeys = {
  resources: (id: string) => ["clusters", id, "resources"] as const,
  workloads: (id: string, ns: string) => ["clusters", id, "workloads", ns] as const,
};

// A 4xx (the cluster's RBAC said no) won't change by asking again; a 503 or
// 502 (agent down, cluster slow) may.
function interval(err: unknown): number | false {
  return err instanceof APIError && err.status < 500 ? false : clusterViewRefetchMs;
}

/** useClusterResources loads a cluster's nodes and totals every 15 s while `enabled`. */
export function useClusterResources(id: string, enabled: boolean) {
  return useQuery({
    queryKey: clusterViewKeys.resources(id),
    queryFn: ({ signal }) => api.get<ClusterResources>(clusterResourcesPath(id), signal),
    enabled: enabled && id !== "",
    retry: false,
    refetchInterval: (q) => interval(q.state.error),
  });
}

/**
 * useClusterWorkloads lists a cluster's pods, in one namespace or ("") all,
 * every 15 s. The last list stays on screen while another namespace loads.
 */
export function useClusterWorkloads(id: string, namespace: string, enabled: boolean) {
  return useQuery({
    queryKey: clusterViewKeys.workloads(id, namespace),
    queryFn: ({ signal }) => api.get<ClusterPodList>(clusterWorkloadsPath(id, namespace), signal),
    enabled: enabled && id !== "",
    retry: false,
    placeholderData: keepPreviousData,
    refetchInterval: (q) => interval(q.state.error),
  });
}
