import { RoleAdmin, RoleOperator, RoleUser, RoleViewer, type Role } from "../api/types.ts";

// What each role may see and do in the portal (doc 10 §2, spec 13 §1.1). The
// roles are not a ladder: a `user` calls models and manages their own account
// but sees no infrastructure, so less than a viewer. Every check names the
// feature; nothing compares roles. The hub enforces every permission itself;
// hiding a button is not security, it only avoids calls that would get a 403.
export type Feature =
  /** Inference endpoints: find them, call them, Try it. Users get the endpoint summary. */
  | "callInference"
  /** Own usage, API tokens and password. */
  | "self"
  /** Clusters, endpoints in full (cluster, runtime), events, runtimes. */
  | "viewInfrastructure"
  /** kubectl through the hub; kubeconfig and kubectl hints in the UI. */
  | "kubectl"
  /** Deploy and delete inference endpoints. */
  | "deployInference"
  /** Add and delete clusters, the install manifest. */
  | "manageClusters"
  /** The web terminal on a cluster. */
  | "webTerminal"
  /** The Users page. */
  | "manageUsers"
  /** Every user's usage, the user filter and grouping by user. */
  | "allUsage"
  /** Every event type and client IPs (doc 10 §14). */
  | "auditEvents"
  /** GPU pods: see the offers (spec 13; the pages are behind a feature flag for now). */
  | "podOffers"
  /** GPU pods: create and manage your own pods. */
  | "ownPods"
  /** GPU pods: every user's pods (GET /api/v1/pods?all=true), stop or destroy any of them. */
  | "allPods"
  /** GPU pods: a cluster's pod settings (GET/PUT /api/v1/clusters/{id}/pod-settings). */
  | "podSettings"
  /** Billing (spec 13 §10.1): your own GPU pod usage and cost, statements. */
  | "billing"
  /** Billing: everyone's usage and statements, filter by user, see billing codes. */
  | "allBilling"
  /** Billing: set prices, see their history; set users' billing codes. */
  | "managePrices"
  /** External endpoints (spec 12 §8): add and delete them, see upstream URLs and key state. */
  | "manageExternal"
  /** A cluster's resources and running pods (GET /clusters/{id}/resources, /workloads). */
  | "clusterView";

const everyone: Role[] = [RoleAdmin, RoleOperator, RoleUser, RoleViewer];

const allowed: Record<Feature, Role[]> = {
  callInference: everyone,
  self: everyone,
  viewInfrastructure: [RoleAdmin, RoleOperator, RoleViewer],
  kubectl: [RoleAdmin, RoleOperator, RoleViewer],
  deployInference: [RoleAdmin, RoleOperator],
  manageClusters: [RoleAdmin],
  webTerminal: [RoleAdmin],
  manageUsers: [RoleAdmin],
  allUsage: [RoleAdmin],
  auditEvents: [RoleAdmin],
  podOffers: everyone,
  ownPods: [RoleAdmin, RoleOperator, RoleUser],
  allPods: [RoleAdmin],
  podSettings: [RoleAdmin],
  billing: [RoleAdmin, RoleOperator, RoleUser],
  allBilling: [RoleAdmin],
  managePrices: [RoleAdmin],
  manageExternal: [RoleAdmin],
  clusterView: [RoleAdmin, RoleOperator],
};

/** can reports whether `role` may use `feature`. An unknown or missing role may use nothing. */
export function can(role: Role | undefined, feature: Feature): boolean {
  return role !== undefined && allowed[feature].includes(role);
}
