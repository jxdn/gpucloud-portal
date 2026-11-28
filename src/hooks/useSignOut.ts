import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { useLogout } from "@/api/authQueries";

/**
 * useSignOut ends the session (POST /api/v1/auth/logout), then drops every
 * cached query and goes to /login, even if the hub call failed.
 */
export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const logout = useLogout();
  return {
    pending: logout.isPending,
    signOut: () =>
      logout.mutate(undefined, {
        onSettled: () => {
          void navigate("/login", { replace: true });
          queryClient.clear();
        },
      }),
  };
}
