// TanStack Query hooks for billing (spec 13 §10.1).
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { billingPricesPath, billingStatementPath, billingUsagePath } from "@/api/paths";
import type { BillingPrice, BillingPricesResponse, BillingUsageResponse, SetPriceRequest, Statement } from "@/api/types";

export const billingKeys = {
  prices: ["billing", "prices"] as const,
  usage: (q: string) => ["billing", "usage", q] as const,
  statement: (month: string) => ["billing", "statement", month] as const,
};

/** useBillingPrices loads the prices in effect and announced (history for admins); they change rarely. */
export function useBillingPrices(enabled = true) {
  return useQuery({
    queryKey: billingKeys.prices,
    queryFn: ({ signal }) => api.get<BillingPricesResponse>(billingPricesPath, signal),
    enabled,
    staleTime: 60_000,
  });
}

/** useBillingUsage loads usage and cost for a query string (billingUsageParams), every 60 s. */
export function useBillingUsage(query: URLSearchParams) {
  const q = query.toString();
  return useQuery({
    queryKey: billingKeys.usage(q),
    queryFn: ({ signal }) => api.get<BillingUsageResponse>(billingUsagePath(query), signal),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
}

/** useStatement loads a month's statement (per user: GPU, disk, total). */
export function useStatement(month: string, enabled = true) {
  return useQuery({
    queryKey: billingKeys.statement(month),
    queryFn: ({ signal }) => api.get<Statement>(billingStatementPath(month), signal),
    enabled: enabled && month !== "",
    placeholderData: keepPreviousData,
  });
}

/** useSetPrice adds a price (admins); it applies from its effective time. */
export function useSetPrice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: SetPriceRequest) => api.post<BillingPrice>(billingPricesPath, req),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["billing"] });
      void qc.invalidateQueries({ queryKey: ["pods", "offers"] });
    },
  });
}
