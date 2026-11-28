import { QueryClient } from "@tanstack/react-query";
import { APIError } from "./client";

// Client errors (4xx) won't succeed on retry; network and 5xx errors get one.
function retry(failureCount: number, error: unknown): boolean {
  if (error instanceof APIError && error.status < 500) {
    return false;
  }
  return failureCount < 1;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry, staleTime: 2_000 },
      mutations: { retry: false },
    },
  });
}
