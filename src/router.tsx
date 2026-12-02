import { lazy, type ComponentType } from "react";
import { createBrowserRouter, Navigate, Outlet } from "react-router";
import { AppLayout } from "@/components/layout/AppLayout";
import { HomeRedirect, LegacyAdminRedirect, RequireFeature } from "@/components/layout/RequireFeature";
import { gpuPodsEnabled } from "@/flags";
import { ChangePasswordPage } from "@/pages/ChangePasswordPage";
import { LoginPage } from "@/pages/LoginPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { RouteError } from "@/pages/RouteError";

// lazyPage loads a page (a named export) in its own chunk on first visit.
// AppLayout's Suspense shows the loading line meanwhile; a failed fetch (a
// stale tab after a deploy) is thrown to the nearest errorElement.
function lazyPage<K extends string, P extends object = object>(
  load: () => Promise<Record<K, ComponentType<P>>>,
  name: K,
) {
  return lazy(async () => ({ default: (await load())[name] }));
}

// The sign-in pages, the shell and the 404 page stay in the main chunk so the
// first paint needs one script. Every page inside the shell is its own chunk.
const ClustersPage = lazyPage(() => import("@/pages/ClustersPage"), "ClustersPage");
const ClusterDetailPage = lazyPage(() => import("@/pages/ClusterDetailPage"), "ClusterDetailPage");
const InferencePage = lazyPage(() => import("@/pages/InferencePage"), "InferencePage");
const DeployInferencePage = lazyPage(() => import("@/pages/DeployInferencePage"), "DeployInferencePage");
const InferenceDetailPage = lazyPage(() => import("@/pages/InferenceDetailPage"), "InferenceDetailPage");
const UsagePage = lazyPage(() => import("@/pages/UsagePage"), "UsagePage");
const EventsPage = lazyPage(() => import("@/pages/EventsPage"), "EventsPage");
const TokensPage = lazyPage(() => import("@/pages/TokensPage"), "TokensPage");
const UsersPage = lazyPage(() => import("@/pages/UsersPage"), "UsersPage");
const OffersPage = lazyPage(() => import("@/pages/OffersPage"), "OffersPage");
const CreatePodPage = lazyPage(() => import("@/pages/CreatePodPage"), "CreatePodPage");
const PodsPage = lazyPage(() => import("@/pages/PodsPage"), "PodsPage");
const PodDetailPage = lazyPage(() => import("@/pages/PodDetailPage"), "PodDetailPage");
const BillingPage = lazyPage(() => import("@/pages/BillingPage"), "BillingPage");
const BillingPricesPage = lazyPage(() => import("@/pages/BillingPricesPage"), "BillingPricesPage");

// Pages for some roles only (doc 10 §2) are wrapped in RequireFeature: other
// roles get "not available for your role" and the page never loads.
//
// UX-1: the user side (/) is for consuming; the Admin area (/admin) is for
// admins only. Inference, pods and usage pages exist on both sides: in the
// Admin area they show the admin view (useCan).
const podsRoutes = gpuPodsEnabled
  ? [
      { path: "offers", element: <RequireFeature feature="podOffers"><OffersPage /></RequireFeature> },
      { path: "offers/create", element: <RequireFeature feature="ownPods"><CreatePodPage /></RequireFeature> },
      { path: "pods", element: <RequireFeature feature="ownPods"><PodsPage /></RequireFeature> },
      { path: "pods/:id", element: <RequireFeature feature="ownPods"><PodDetailPage /></RequireFeature> },
      { path: "billing", element: <RequireFeature feature="billing"><BillingPage /></RequireFeature> },
    ]
  : [];

const adminPodsRoutes = gpuPodsEnabled
  ? [
      { path: "pods", element: <PodsPage /> },
      { path: "pods/:id", element: <PodDetailPage /> },
      { path: "billing", element: <BillingPricesPage /> },
      { path: "billing/usage", element: <BillingPage /> },
    ]
  : [];

// The Admin area: one guard for every page under /admin.
const adminRoutes = {
  path: "admin",
  element: (
    <RequireFeature feature="adminArea">
      <Outlet />
    </RequireFeature>
  ),
  children: [
    { index: true, element: <Navigate to="/admin/clusters" replace /> },
    { path: "clusters", element: <ClustersPage /> },
    { path: "clusters/:id", element: <ClusterDetailPage /> },
    { path: "inference", element: <InferencePage /> },
    { path: "inference/new", element: <DeployInferencePage /> },
    { path: "inference/:id", element: <InferenceDetailPage /> },
    { path: "usage", element: <UsagePage /> },
    { path: "events", element: <EventsPage /> },
    { path: "users", element: <UsersPage /> },
    ...adminPodsRoutes,
    { path: "*", element: <NotFoundPage /> },
  ],
};

// Routes from spec 09 §11.2 and doc 10 §13.
export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage />, errorElement: <RouteError /> },
  { path: "/change-password", element: <ChangePasswordPage />, errorElement: <RouteError /> },
  {
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      {
        // Errors in a page (including a chunk that failed to load) render
        // inside the shell, so the sidebar stays usable.
        errorElement: <RouteError fullScreen={false} />,
        children: [
          { index: true, element: <HomeRedirect /> },
          { path: "inference", element: <InferencePage /> },
          { path: "inference/new", element: <RequireFeature feature="deployInference"><DeployInferencePage /></RequireFeature> },
          { path: "inference/:id", element: <InferenceDetailPage /> },
          { path: "usage", element: <UsagePage /> },
          { path: "settings/tokens", element: <TokensPage /> },
          ...podsRoutes,
          // Old addresses (bookmarks, links in mail) move into the Admin area.
          { path: "clusters", element: <LegacyAdminRedirect /> },
          { path: "clusters/:id", element: <LegacyAdminRedirect /> },
          { path: "events", element: <LegacyAdminRedirect /> },
          adminRoutes,
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
