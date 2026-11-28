import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { LogOut } from "lucide-react";
import { api } from "@/api/client";
import type { User } from "@/api/types";

function initials(name: string): string {
  return name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

/** UserBlock sits at the bottom of the sidebar: who is signed in, and sign out. */
export function UserBlock({ me, loading }: { me: User | undefined; loading: boolean }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const signOut = useMutation({
    mutationFn: () => api.post<void>("/api/v1/auth/logout"),
    onSettled: () => {
      queryClient.clear();
      navigate("/login", { replace: true });
    },
  });

  const name = me?.displayName || me?.username;
  return (
    <div className="flex items-center gap-3 border-t border-sidebar-border px-4 py-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground">
        {name ? initials(name) : "?"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-sidebar-accent-foreground">
          {name ?? (loading ? "Loading…" : "Not signed in")}
        </p>
        {me && <p className="truncate text-xs text-sidebar-muted capitalize">{me.role}</p>}
      </div>
      {me && (
        <button
          type="button"
          onClick={() => signOut.mutate()}
          disabled={signOut.isPending}
          title="Sign out"
          aria-label="Sign out"
          className="rounded-md p-1.5 text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground disabled:opacity-50"
        >
          <LogOut className="size-4" />
        </button>
      )}
    </div>
  );
}
