// TanStack Query hooks for GPU pods (spec 13 §5.5). Only the pod pages import
// this file, so it stays in their lazy chunks.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { APIError, api } from "@/api/client";
import {
  clusterPodSettingsPath,
  podActionPath,
  podEventsPath,
  podOffersPath,
  podPath,
  podsListFor,
  podsPath,
  podTemplatesPath,
  type PodAction,
} from "@/api/paths";
import type { ClusterPodSettings, CreatePodRequest, GPUOffer, Pod, PodEventList, PodTemplate } from "@/api/types";
import {
  offerQueryToParams,
  offerRefetchMs,
  podEvents,
  podEventsRefetchMs,
  podListRefetchMs,
  podRefetchMs,
  type OfferQuery,
} from "@/lib/pods";

export const podKeys = {
  offers: (q: OfferQuery) => ["pods", "offers", q] as const,
  templates: ["pods", "templates"] as const,
  lists: ["pods", "list"] as const,
  list: (all: boolean) => ["pods", "list", all] as const,
  item: (id: string) => ["pods", "item", id] as const,
  events: (id: string) => ["pods", "events", id] as const,
  settings: (clusterId: string) => ["clusters", clusterId, "pod-settings"] as const,
};

// Keep polling through network and 5xx errors, not after a 4xx.
function stopOnClientError(err: unknown): boolean {
  return err instanceof APIError && err.status < 500;
}

/** usePodOffers lists GPU offers for the filter, every 10 s; the last result stays up while a new filter loads. */
export function usePodOffers(q: OfferQuery) {
  return useQuery({
    queryKey: podKeys.offers(q),
    queryFn: ({ signal }) => api.get<GPUOffer[]>(podOffersPath(offerQueryToParams(q)), signal),
    placeholderData: (prev) => prev,
    refetchInterval: (query) => (stopOnClientError(query.state.error) ? false : offerRefetchMs),
  });
}

/** usePodTemplates lists the templates this user may start (custom only if the hub returns it). */
export function usePodTemplates(enabled = true) {
  return useQuery({
    queryKey: podKeys.templates,
    queryFn: ({ signal }) => api.get<PodTemplate[]>(podTemplatesPath, signal),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** usePods lists the caller's pods (or every pod, for an admin with all), every 5 s. */
export function usePods(all: boolean) {
  return useQuery({
    queryKey: podKeys.list(all),
    queryFn: ({ signal }) => api.get<Pod[]>(podsListFor(all), signal),
    refetchInterval: (query) => (stopOnClientError(query.state.error) ? false : podListRefetchMs),
  });
}

/** usePod loads one pod: every 2 s while its phase changes, every 10 s once settled. */
export function usePod(id: string) {
  return useQuery({
    queryKey: podKeys.item(id),
    queryFn: ({ signal }) => api.get<Pod>(podPath(id), signal),
    enabled: id !== "",
    refetchInterval: (query) =>
      stopOnClientError(query.state.error) ? false : podRefetchMs(query.state.data?.phase),
  });
}

/** usePodEvents loads the merged hub and Kubernetes events, newest first, every 10 s. */
export function usePodEvents(id: string) {
  return useQuery({
    queryKey: podKeys.events(id),
    queryFn: ({ signal }) => api.get<PodEventList>(podEventsPath(id), signal),
    select: podEvents,
    refetchInterval: (query) => (stopOnClientError(query.state.error) ? false : podEventsRefetchMs),
  });
}

function usePodUpdated() {
  const qc = useQueryClient();
  return (id: string, pod: Pod | undefined) => {
    if (pod && typeof pod === "object" && pod.id === id) {
      qc.setQueryData(podKeys.item(id), pod);
    } else {
      void qc.invalidateQueries({ queryKey: podKeys.item(id), exact: true });
    }
    void qc.invalidateQueries({ queryKey: podKeys.lists });
    void qc.invalidateQueries({ queryKey: podKeys.events(id), exact: true });
  };
}

export function useCreatePod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreatePodRequest) => api.post<Pod>(podsPath, req),
    onSuccess: (pod) => {
      qc.setQueryData(podKeys.item(pod.id), pod);
      void qc.invalidateQueries({ queryKey: podKeys.lists });
      void qc.invalidateQueries({ queryKey: ["pods", "offers"] });
    },
  });
}

/** usePodAction sends Stop, Start or Restart. */
export function usePodAction() {
  const updated = usePodUpdated();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: PodAction }) => api.post<Pod | undefined>(podActionPath(id, action)),
    onSuccess: (pod, { id }) => updated(id, pod),
  });
}

/** useDeletePod destroys a pod and its disk; the hub answers 202 with phase Deleting. */
export function useDeletePod() {
  const updated = usePodUpdated();
  return useMutation({
    mutationFn: (id: string) => api.delete<Pod | undefined>(podPath(id)),
    onSuccess: (pod, id) => updated(id, pod),
  });
}

export function useClusterPodSettings(clusterId: string, enabled = true) {
  return useQuery({
    queryKey: podKeys.settings(clusterId),
    queryFn: ({ signal }) => api.get<ClusterPodSettings>(clusterPodSettingsPath(clusterId), signal),
    enabled: enabled && clusterId !== "",
  });
}

export function useUpdateClusterPodSettings(clusterId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: ClusterPodSettings) => api.put<ClusterPodSettings | undefined>(clusterPodSettingsPath(clusterId), s),
    onSuccess: (saved) => {
      if (saved) {
        qc.setQueryData(podKeys.settings(clusterId), saved);
      } else {
        void qc.invalidateQueries({ queryKey: podKeys.settings(clusterId) });
      }
      void qc.invalidateQueries({ queryKey: ["pods", "offers"] });
    },
  });
}
