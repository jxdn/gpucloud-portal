// TanStack Query hooks for external endpoints (spec 12 §8).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { externalEndpointPath, externalEndpointsPath } from "@/api/paths";
import type { CreateExternalEndpointRequest, ExternalEndpoint } from "@/api/types";
import type { AnyExternal } from "@/lib/external";
import { listRefetchMs } from "@/lib/polling";

export const externalKeys = {
  list: ["external", "list"] as const,
};

/**
 * useExternalEndpoints lists external endpoints every 5 s, like the other
 * endpoint lists. Health comes from the hub's own 60 s check. Admins get the
 * full view, everyone else the summary.
 */
export function useExternalEndpoints() {
  return useQuery({
    queryKey: externalKeys.list,
    queryFn: ({ signal }) => api.get<AnyExternal[]>(externalEndpointsPath, signal),
    refetchInterval: listRefetchMs,
  });
}

/** useCreateExternal adds an endpoint (admin, 201). */
export function useCreateExternal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateExternalEndpointRequest) => api.post<ExternalEndpoint>(externalEndpointsPath, req),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: externalKeys.list });
      void qc.invalidateQueries({ queryKey: ["events"] });
    },
  });
}

/** useDeleteExternal deletes an endpoint (admin, 204). */
export function useDeleteExternal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(externalEndpointPath(id)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: externalKeys.list });
      void qc.invalidateQueries({ queryKey: ["events"] });
    },
  });
}
