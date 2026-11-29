// TanStack Query hooks for clusters, inference endpoints, runtimes, events and the system CA.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { APIError, api } from "@/api/client";
import {
  clusterPath,
  clustersPath,
  eventsPath,
  inferenceListFor,
  inferenceListPath,
  inferencePath,
  runtimesPath,
  systemCAPath,
  systemStatusPath,
  usagePath,
  type EventFilter,
  type UsageParams,
} from "@/api/paths";
import type {
  Cluster,
  CreateClusterRequest,
  CreateClusterResponse,
  CreateInferenceRequest,
  Event,
  InferenceEndpoint,
  Runtime,
  SystemCA,
  SystemStatus,
  UsageResponse,
} from "@/api/types";
import type { AnyEndpoint } from "@/lib/inference";
import { clusterRefetchMs, endpointRefetchMs, listRefetchMs, waitForConnectedMs } from "@/lib/polling";
import { usageRefetchMs } from "@/lib/usage";

export const queryKeys = {
  clusters: ["clusters"] as const,
  cluster: (id: string) => ["clusters", id] as const,
  events: (f: EventFilter) => ["events", f] as const,
  systemCA: ["system", "ca"] as const,
  runtimes: ["runtimes"] as const,
  inferenceLists: ["inference", "list"] as const,
  inferenceList: (clusterId: string) => ["inference", "list", clusterId] as const,
  inferenceItem: (id: string) => ["inference", "item", id] as const,
  usage: (p: UsageParams) => ["usage", p] as const,
  systemStatus: ["system", "status"] as const,
};

// stopOnClientError keeps polling through network and 5xx errors, but not
// after a 404 or 403, which won't fix themselves.
function stopOnClientError(err: unknown): boolean {
  return err instanceof APIError && err.status < 500;
}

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
      if (stopOnClientError(query.state.error)) {
        return false;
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

/** useRuntimes lists the runtimes this user may deploy (spec 09 §8.1); the catalog rarely changes. */
export function useRuntimes(enabled = true) {
  return useQuery({
    queryKey: queryKeys.runtimes,
    queryFn: ({ signal }) => api.get<Runtime[]>(runtimesPath, signal),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/**
 * useInferenceList lists endpoints, all or one cluster's (deleting ones
 * included), every 5 s. A user gets summaries (AnyEndpoint).
 */
export function useInferenceList(clusterId = "") {
  return useQuery({
    queryKey: queryKeys.inferenceList(clusterId),
    queryFn: ({ signal }) => api.get<AnyEndpoint[]>(inferenceListFor(clusterId), signal),
    refetchInterval: listRefetchMs,
  });
}

/**
 * useInference loads one endpoint: every 2 s while its phase changes, every
 * 10 s once Ready or Failed (spec 09 §11.2). A user gets the summary.
 */
export function useInference(id: string) {
  return useQuery({
    queryKey: queryKeys.inferenceItem(id),
    queryFn: ({ signal }) => api.get<AnyEndpoint>(inferencePath(id), signal),
    enabled: id !== "",
    refetchInterval: (query) =>
      stopOnClientError(query.state.error) ? false : endpointRefetchMs(query.state.data?.phase),
  });
}

export function useCreateInference() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateInferenceRequest) => api.post<InferenceEndpoint>(inferenceListPath, req),
    onSuccess: (ep) => {
      qc.setQueryData(queryKeys.inferenceItem(ep.id), ep);
      void qc.invalidateQueries({ queryKey: queryKeys.inferenceLists });
      void qc.invalidateQueries({ queryKey: ["events"] });
    },
  });
}

/** useDeleteInference asks the hub to delete an endpoint; it answers 202 with phase Deleting. */
export function useDeleteInference() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<InferenceEndpoint>(inferencePath(id)),
    // The item is not refetched: the caller navigates away, and the endpoint
    // may already be gone (404) if its cluster never connected.
    onSuccess: (ep, id) => {
      if (ep) {
        qc.setQueryData(queryKeys.inferenceItem(id), ep);
      }
      void qc.invalidateQueries({ queryKey: queryKeys.inferenceLists });
      void qc.invalidateQueries({ queryKey: ["events"] });
    },
  });
}

/**
 * useUsage loads token usage (spec 12 §4), every 15 s while the tab is
 * visible (TanStack Query pauses interval refetches in a hidden tab). With
 * `keepPrevious`, the last result stays on screen (isPlaceholderData) while
 * another range or filter loads.
 */
export function useUsage(p: UsageParams, opts: { enabled?: boolean; keepPrevious?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.usage(p),
    queryFn: ({ signal }) => api.get<UsageResponse>(usagePath(p), signal),
    enabled: opts.enabled ?? true,
    placeholderData: opts.keepPrevious ? (prev) => prev : undefined,
    refetchInterval: (query) => (stopOnClientError(query.state.error) ? false : usageRefetchMs),
  });
}

/** useSystemStatus loads which add-ons the hub has (spec 12 §5), every 30 s. */
export function useSystemStatus() {
  return useQuery({
    queryKey: queryKeys.systemStatus,
    queryFn: ({ signal }) => api.get<SystemStatus>(systemStatusPath, signal),
    refetchInterval: 30_000,
  });
}
