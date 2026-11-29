import { lazy, type ComponentType } from "react";
import { createBrowserRouter, Navigate } from "react-router";
import { AppLayout } from "@/components/layout/AppLayout";
import { ChangePasswordPage } from "@/pages/ChangePasswordPage";
import { LoginPage } from "@/pages/LoginPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { RouteError } from "@/pages/RouteError";

// lazyPage loads a page (a named export) in its own chunk on first visit.
// AppLayout's Suspense shows the loading line meanwhile; a failed fetch (a
// stale tab after a deploy) is thrown to the nearest errorElement.
function lazyPage<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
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
          { index: true, element: <Navigate to="/clusters" replace /> },
          { path: "clusters", element: <ClustersPage /> },
          { path: "clusters/:id", element: <ClusterDetailPage /> },
          { path: "inference", element: <InferencePage /> },
          { path: "inference/new", element: <DeployInferencePage /> },
          { path: "inference/:id", element: <InferenceDetailPage /> },
          { path: "usage", element: <UsagePage /> },
          { path: "events", element: <EventsPage /> },
          { path: "settings/tokens", element: <TokensPage /> },
          { path: "admin/users", element: <UsersPage /> },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
