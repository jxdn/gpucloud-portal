// TanStack Query hooks for clusters, events and the system CA.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { APIError, api } from "@/api/client";
import { clusterPath, clustersPath, eventsPath, systemCAPath, type EventFilter } from "@/api/paths";
import type { Cluster, CreateClusterRequest, CreateClusterResponse, Event, SystemCA } from "@/api/types";
import { clusterRefetchMs, listRefetchMs, waitForConnectedMs } from "@/lib/polling";

export const queryKeys = {
  clusters: ["clusters"] as const,
  cluster: (id: string) => ["clusters", id] as const,
  events: (f: EventFilter) => ["events", f] as const,
  systemCA: ["system", "ca"] as const,
};

/** useClusters lists every cluster, refreshed every 5 s. */
export function useClusters(enabled = true) {
  return useQuery({
    queryKey: queryKeys.clusters,
    enabled,
    queryFn: ({ signal }) => api.get<Cluster[]>(clustersPath, signal),
    refetchInterval: listRefetchMs,
  });
}

/**
 * useCluster loads one cluster. By default it polls every 2 s until the
 * cluster is Connected, then every 10 s; `waitForConnected` stops polling
 * once Connected (the Add cluster dialog).
 */
export function useCluster(id: string, opts: { waitForConnected?: boolean; enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.cluster(id),
    queryFn: ({ signal }) => api.get<Cluster>(clusterPath(id), signal),
    enabled: (opts.enabled ?? true) && id !== "",
    refetchInterval: (query) => {
      const err = query.state.error;
      if (err instanceof APIError && err.status < 500) {
        return false; // a 404 or 403 won't fix itself; network and 5xx errors keep polling
      }
      const status = query.state.data?.status;
      return opts.waitForConnected ? waitForConnectedMs(status) : clusterRefetchMs(status);
    },
  });
}

/**
 * useCreateCluster posts a new cluster. The response holds the agent token,
 * so it is never written to the query cache: only the dialog's state keeps it,
 * and the dialog calls reset() when it closes.
 */
export function useCreateCluster() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateClusterRequest) => api.post<CreateClusterResponse>(clustersPath, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.clusters, exact: true }),
    gcTime: 0,
  });
}

export function useDeleteCluster() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(clusterPath(id)),
    // Not awaited: the caller navigates away right after, so the detail
    // page doesn't refetch the deleted cluster and flash a 404.
    onSuccess: (_data, id) => {
      qc.removeQueries({ queryKey: queryKeys.cluster(id), exact: true });
      void qc.invalidateQueries({ queryKey: queryKeys.clusters, exact: true });
      void qc.invalidateQueries({ queryKey: ["events"] });
    },
  });
}

/** useEvents lists events, newest first, refreshed every 5 s. */
export function useEvents(f: EventFilter = {}) {
  return useQuery({
    queryKey: queryKeys.events(f),
    queryFn: ({ signal }) => api.get<Event[]>(eventsPath(f), signal),
    refetchInterval: listRefetchMs,
  });
}

/** useSystemCA loads the gateway CA's fingerprint, only when the hub needs one. */
export function useSystemCA(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.systemCA,
    queryFn: ({ signal }) => api.get<SystemCA>(systemCAPath, signal),
    enabled,
    staleTime: 5 * 60_000,
  });
}
