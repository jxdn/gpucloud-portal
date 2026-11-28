// TanStack Query hooks for sign-in, passwords, API tokens and users (doc 10 §11).
//
// Secrets (a new token, a temporary password) only ever live in a mutation's
// result: never in the query cache, never in storage. Those mutations use
// gcTime 0, and the dialogs call reset() when they close.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiFetch } from "@/api/client";
import {
  authLoginPath,
  authLogoutPath,
  authPasswordPath,
  authProvidersPath,
  tokenPath,
  tokensPath,
  userPath,
  userResetPasswordPath,
  usersPath,
} from "@/api/paths";
import type {
  APIToken,
  ChangePasswordRequest,
  CreateTokenRequest,
  CreateTokenResponse,
  CreateUserRequest,
  CreateUserResponse,
  LoginRequest,
  LoginResponse,
  ProviderInfo,
  ResetPasswordResponse,
  UpdateUserRequest,
  User,
} from "@/api/types";
import { meQueryKey } from "@/hooks/useMe";

export const authQueryKeys = {
  providers: ["auth", "providers"] as const,
  tokens: ["tokens"] as const,
  users: ["users"] as const,
};

/** useProviders lists the sign-in providers (public). */
export function useProviders() {
  return useQuery({
    queryKey: authQueryKeys.providers,
    queryFn: ({ signal }) => apiFetch<ProviderInfo[]>(authProvidersPath, { signal, skipUnauthorizedHandler: true }),
    staleTime: 5 * 60_000,
  });
}

/**
 * useLogin signs in. A wrong password is shown in the form, so the 401 hook
 * is skipped. On success every cached query of a previous user is dropped
 * and the new user is cached as "me".
 */
export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: LoginRequest) =>
      apiFetch<LoginResponse>(authLoginPath, { method: "POST", body: req, skipUnauthorizedHandler: true }),
    onSuccess: (res) => {
      qc.removeQueries();
      qc.setQueryData(meQueryKey, res.user);
    },
    gcTime: 0,
  });
}

/** useLogout ends the session; the caller clears the cache and goes to /login whatever happens. */
export function useLogout() {
  return useMutation({ mutationFn: () => apiFetch<void>(authLogoutPath, { method: "POST", skipUnauthorizedHandler: true }) });
}

/**
 * useChangePassword changes the signed-in local user's password. A wrong
 * current password is a 401 invalid_credentials from the hub, shown in the
 * form, so the 401 hook is skipped here too.
 */
export function useChangePassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ChangePasswordRequest) =>
      apiFetch<void>(authPasswordPath, { method: "POST", body: req, skipUnauthorizedHandler: true }),
    onSuccess: () => {
      qc.setQueryData<User>(meQueryKey, (u) => (u ? { ...u, mustChangePassword: false } : u));
      void qc.invalidateQueries({ queryKey: meQueryKey });
    },
    gcTime: 0,
  });
}

/** useTokens lists the signed-in user's API tokens (ephemeral web-shell tokens are hidden by the hub). */
export function useTokens() {
  return useQuery({
    queryKey: authQueryKeys.tokens,
    queryFn: ({ signal }) => api.get<APIToken[]>(tokensPath, signal),
  });
}

/** useCreateToken creates a token. The secret is in the result only, once. */
export function useCreateToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateTokenRequest) => api.post<CreateTokenResponse>(tokensPath, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: authQueryKeys.tokens }),
    gcTime: 0,
  });
}

export function useRevokeToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(tokenPath(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: authQueryKeys.tokens }),
  });
}

/** useUsers lists every user (admin). */
export function useUsers(enabled = true) {
  return useQuery({
    queryKey: authQueryKeys.users,
    queryFn: ({ signal }) => api.get<User[]>(usersPath, signal),
    enabled,
  });
}

/** useCreateUser creates a local user. The temporary password is in the result only, once. */
export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateUserRequest) => api.post<CreateUserResponse>(usersPath, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: authQueryKeys.users }),
    gcTime: 0,
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: string; req: UpdateUserRequest }) => api.patch<User>(userPath(id), req),
    onSuccess: () => qc.invalidateQueries({ queryKey: authQueryKeys.users }),
  });
}

/** useResetPassword gives a local user a new temporary password, in the result only, once. */
export function useResetPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<ResetPasswordResponse>(userResetPasswordPath(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: authQueryKeys.users }),
    gcTime: 0,
  });
}

export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(userPath(id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: authQueryKeys.users }),
  });
}
