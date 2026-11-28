import { createBrowserRouter, Navigate } from "react-router";
import { AppLayout } from "@/components/layout/AppLayout";
import { ChangePasswordPage } from "@/pages/ChangePasswordPage";
import { ClusterDetailPage } from "@/pages/ClusterDetailPage";
import { ClustersPage } from "@/pages/ClustersPage";
import { EventsPage } from "@/pages/EventsPage";
import { DeployInferencePage } from "@/pages/DeployInferencePage";
import { InferenceDetailPage } from "@/pages/InferenceDetailPage";
import { InferencePage } from "@/pages/InferencePage";
import { LoginPage } from "@/pages/LoginPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { RouteError } from "@/pages/RouteError";
import { TokensPage } from "@/pages/TokensPage";
import { UsersPage } from "@/pages/UsersPage";

// Routes from spec 09 §11.2 and doc 10 §13.
export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage />, errorElement: <RouteError /> },
  { path: "/change-password", element: <ChangePasswordPage />, errorElement: <RouteError /> },
  {
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Navigate to="/clusters" replace /> },
      { path: "clusters", element: <ClustersPage /> },
      { path: "clusters/:id", element: <ClusterDetailPage /> },
      { path: "inference", element: <InferencePage /> },
      { path: "inference/new", element: <DeployInferencePage /> },
      { path: "inference/:id", element: <InferenceDetailPage /> },
      { path: "events", element: <EventsPage /> },
      { path: "settings/tokens", element: <TokensPage /> },
      { path: "admin/users", element: <UsersPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
