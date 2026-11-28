import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { User } from "@/api/types";

export const meQueryKey = ["auth", "me"] as const;

/** useMe loads the signed-in user (doc 10 §11: GET /api/v1/auth/me). A 401 sends the browser to /login. */
export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: ({ signal }) => api.get<User>("/api/v1/auth/me", signal),
    staleTime: 60_000,
  });
}
