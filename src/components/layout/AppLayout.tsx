import { Suspense } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { changePasswordPath } from "@/api/client";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Loading } from "@/components/Spinner";
import { useMe } from "@/hooks/useMe";
import { Sidebar } from "./Sidebar";
import { UserMenu } from "./UserMenu";

/**
 * AppLayout is the signed-in shell: sidebar, top bar with the hub URL and the
 * user menu, page content. It waits for GET /api/v1/auth/me: a 401 sends the
 * browser to /login (API client hook), and a user who must change their
 * password goes to /change-password first (doc 10 §4.3).
 */
export function AppLayout() {
  const me = useMe();
  const { pathname, search } = useLocation();

  if (me.data?.mustChangePassword) {
    return <Navigate to={changePasswordPath(pathname + search)} replace />;
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar role={me.data?.role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-end gap-4 border-b bg-card px-6">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Hub <span className="font-mono text-foreground">{window.location.origin}</span>
          </span>
          {me.data && <UserMenu me={me.data} />}
        </header>
        <main className="flex-1 px-6 py-8 lg:px-8">
          <div className="mx-auto max-w-6xl">
            {me.data ? (
              // Pages load lazily (router.tsx); the shell stays while one loads.
              <Suspense fallback={<Loading />}>
                <Outlet />
              </Suspense>
            ) : me.isError ? (
              <ErrorAlert error={me.error} title="Could not load your account" />
            ) : (
              <Loading />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
