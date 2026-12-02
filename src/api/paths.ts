// Hub API paths (spec 09 §7.1). IDs come from the hub or the URL bar, so
// every path segment and query value is encoded.

export const clustersPath = "/api/v1/clusters";

export function clusterPath(id: string): string {
  return `${clustersPath}/${encodeURIComponent(id)}`;
}

export const systemCAPath = "/api/v1/system/ca";

/** caDownloadPath is the public CA bundle download (doc 11 §2.5), not under /api. */
export const caDownloadPath = "/ca.pem";

export const runtimesPath = "/api/v1/runtimes";

export const inferenceListPath = "/api/v1/inference";

/** inferenceListFor lists endpoints, all of them or one cluster's. */
export function inferenceListFor(clusterId?: string): string {
  return clusterId ? `${inferenceListPath}?${new URLSearchParams({ clusterId })}` : inferenceListPath;
}

export function inferencePath(id: string): string {
  return `${inferenceListPath}/${encodeURIComponent(id)}`;
}

/**
 * endpointChatPath is the same-origin path of an endpoint's chat completions
 * on the inference proxy (spec 09 §7.4). Try it uses this rather than the
 * absolute URL from the hub, so the request stays on the portal's origin
 * (and the Vite dev proxy) with the session cookie.
 */
export function endpointChatPath(id: string): string {
  return `/ep/${encodeURIComponent(id)}/v1/chat/completions`;
}

export interface EventFilter {
  clusterId?: string;
  endpointId?: string;
  /** Exact actor, e.g. "local:admin" (doc 10 §14). */
  actor?: string;
  /** Exact event type, e.g. "endpoint.created". */
  type?: string;
  limit?: number;
}

/** eventsPath builds GET /api/v1/events with only the filters that are set. */
export function eventsPath(f: EventFilter = {}): string {
  const q = new URLSearchParams();
  if (f.clusterId) {
    q.set("clusterId", f.clusterId);
  }
  if (f.endpointId) {
    q.set("endpointId", f.endpointId);
  }
  if (f.actor) {
    q.set("actor", f.actor);
  }
  if (f.type) {
    q.set("type", f.type);
  }
  if (f.limit !== undefined) {
    q.set("limit", String(f.limit));
  }
  const qs = q.toString();
  return qs ? `/api/v1/events?${qs}` : "/api/v1/events";
}

// Auth API (doc 10 §11).
export const authProvidersPath = "/api/v1/auth/providers";
export const authLoginPath = "/api/v1/auth/login";
export const authLogoutPath = "/api/v1/auth/logout";
export const authMePath = "/api/v1/auth/me";
export const authPasswordPath = "/api/v1/auth/password";

export const tokensPath = "/api/v1/tokens";

export function tokenPath(id: string): string {
  return `${tokensPath}/${encodeURIComponent(id)}`;
}

export const usersPath = "/api/v1/users";

export function userPath(id: string): string {
  return `${usersPath}/${encodeURIComponent(id)}`;
}

export function userResetPasswordPath(id: string): string {
  return `${userPath(id)}/reset-password`;
}

/** UsageParams are the query parameters of the usage API (spec 12 §4); dates are UTC, `to` exclusive. */
export interface UsageParams {
  from: string;
  to: string;
  groupBy: string[];
  endpointId?: string;
  userId?: string;
}

function usageQuery(p: UsageParams): string {
  const q = new URLSearchParams({ from: p.from, to: p.to, groupBy: p.groupBy.join(",") });
  if (p.endpointId) {
    q.set("endpointId", p.endpointId);
  }
  if (p.userId) {
    q.set("userId", p.userId);
  }
  return q.toString();
}

/** usagePath builds GET /api/v1/usage. */
export function usagePath(p: UsageParams): string {
  return `/api/v1/usage?${usageQuery(p)}`;
}

/** usageExportPath builds GET /api/v1/usage/export.csv with the same parameters. */
export function usageExportPath(p: UsageParams): string {
  return `/api/v1/usage/export.csv?${usageQuery(p)}`;
}

export const systemStatusPath = "/api/v1/system/status";

// GPU pods (spec 13 §5.5).
export const podsPath = "/api/v1/pods";
export const podOffersBase = "/api/v1/pods/offers";
export const podTemplatesPath = "/api/v1/pods/templates";

/** podsListFor lists the caller's pods, or every pod with all (admins only). */
export function podsListFor(all: boolean): string {
  return all ? `${podsPath}?all=true` : podsPath;
}

/** podOffersPath builds GET /api/v1/pods/offers from the filter's query string. */
export function podOffersPath(query: URLSearchParams): string {
  const qs = query.toString();
  return qs ? `${podOffersBase}?${qs}` : podOffersBase;
}

export function podPath(id: string): string {
  return `${podsPath}/${encodeURIComponent(id)}`;
}

export type PodAction = "stop" | "start" | "restart";

export function podActionPath(id: string, action: PodAction): string {
  return `${podPath(id)}/${action}`;
}

export function podEventsPath(id: string): string {
  return `${podPath(id)}/events`;
}

export function clusterPodSettingsPath(clusterId: string): string {
  return `${clusterPath(clusterId)}/pod-settings`;
}

// Billing (spec 13 §10.1).
export const billingPricesPath = "/api/v1/billing/prices";

/** billingUsagePath builds GET /api/v1/billing/usage, or its CSV export. */
export function billingUsagePath(query: URLSearchParams, csv = false): string {
  return `/api/v1/billing/usage${csv ? "/export.csv" : ""}?${query}`;
}

/** billingStatementPath builds GET /api/v1/billing/statements for a month (YYYY-MM) and, for admins, a user. */
export function billingStatementPath(month: string): string {
  return `/api/v1/billing/statements?${new URLSearchParams({ month })}`;
}

/** podLinksPath is POST /api/v1/pods/{id}/links: a one-time browser link to a pod port (spec 13 §10.2). */
export function podLinksPath(id: string): string {
  return `${podPath(id)}/links`;
}

/** External endpoints (spec 12 §8): list and create; one by ID to get or delete. */
export const externalEndpointsPath = "/api/v1/external-endpoints";

export function externalEndpointPath(id: string): string {
  return `${externalEndpointsPath}/${encodeURIComponent(id)}`;
}

/** Cluster view (CV-1): a cluster's nodes and resources. */
export function clusterResourcesPath(id: string): string {
  return `${clusterPath(id)}/resources`;
}

/** clusterWorkloadsPath lists a cluster's pods, in every namespace or one. */
export function clusterWorkloadsPath(id: string, namespace?: string): string {
  const base = `${clusterPath(id)}/workloads`;
  return namespace ? `${base}?${new URLSearchParams({ namespace })}` : base;
}
