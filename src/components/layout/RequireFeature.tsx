import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useHomePath } from "@/hooks/useArea";
import { useMe } from "@/hooks/useMe";
import { legacyAdminPath } from "@/lib/nav";
import { can, type Feature } from "@/lib/roles";
import { NotAvailablePage } from "@/pages/NotAvailablePage";

/**
 * RequireFeature renders a route's page only for roles that may use it;
 * others get a "not available for your role" page instead. The page (and its
 * chunk) is never loaded, so it sends no request that would get a 403. It
 * sits inside AppLayout, which renders pages only once /auth/me has loaded.
 */
export function RequireFeature({ feature, children }: { feature: Feature; children: ReactNode }) {
  const me = useMe();
  if (!can(me.data?.role, feature)) {
    return <NotAvailablePage role={me.data?.role} />;
  }
  return children;
}

/** HomeRedirect sends "/" to the role's start page. */
export function HomeRedirect() {
  return <Navigate to={useHomePath()} replace />;
}

/** LegacyAdminRedirect sends an old address (/clusters…, /events…) to the Admin area (UX-1). */
export function LegacyAdminRedirect() {
  const { pathname, search } = useLocation();
  return <Navigate to={legacyAdminPath(pathname, search)} replace />;
}
