import { Suspense } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { changePasswordPath } from "@/api/client";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Loading } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { gpuPodsEnabled } from "@/flags";
import { useMe } from "@/hooks/useMe";
import { areaOf, areaSwitch } from "@/lib/nav";
import { can } from "@/lib/roles";
import { cn } from "@/lib/utils";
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
  // UX-1: the Admin area (/admin) has its own menu and an amber header; only
  // admins see it, and only they get the switch between the two sides.
  const area = can(me.data?.role, "adminArea") ? areaOf(pathname) : "user";
  const switchTo = areaSwitch(me.data?.role, area, { pods: gpuPodsEnabled });

  if (me.data?.mustChangePassword) {
    return <Navigate to={changePasswordPath(pathname + search)} replace />;
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar role={me.data?.role} area={area} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            "flex h-14 items-center justify-end gap-4 border-b bg-card px-6",
            area === "admin" && "border-b-amber-300 bg-amber-50",
          )}
        >
          {area === "admin" && (
            <span className="mr-auto inline-flex items-center gap-1.5 text-sm font-semibold text-amber-900">
              <ShieldCheck className="size-4" /> Admin area
            </span>
          )}
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Hub <span className="font-mono text-foreground">{window.location.origin}</span>
          </span>
          {switchTo && (
            <Button asChild size="sm" variant={area === "admin" ? "outline" : "secondary"}>
              <Link to={switchTo.to}>
                {area === "admin" ? <ArrowLeft /> : <ShieldCheck />} {switchTo.label}
              </Link>
            </Button>
          )}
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
