// Hub API paths (spec 09 §7.1). IDs come from the hub or the URL bar, so
// every path segment and query value is encoded.

export const clustersPath = "/api/v1/clusters";

export function clusterPath(id: string): string {
  return `${clustersPath}/${encodeURIComponent(id)}`;
}

export const systemCAPath = "/api/v1/system/ca";

/** caDownloadPath is the public CA bundle download (doc 11 §2.5), not under /api. */
export const caDownloadPath = "/ca.pem";

export interface EventFilter {
  clusterId?: string;
  endpointId?: string;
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
  if (f.limit !== undefined) {
    q.set("limit", String(f.limit));
  }
  const qs = q.toString();
  return qs ? `/api/v1/events?${qs}` : "/api/v1/events";
}
