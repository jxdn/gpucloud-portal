// Time formatting for tables. The hub sends RFC 3339 UTC timestamps.

/**
 * formatRelative turns a timestamp into "just now", "42s ago", "5m ago",
 * "3h ago" or "2d ago" relative to now. A missing or unparsable timestamp is
 * "never". Times slightly in the future (clock skew) count as "just now".
 */
export function formatRelative(iso: string | undefined, now: number = Date.now()): string {
  if (!iso) {
    return "never";
  }
  const t = Date.parse(iso);
  if (Number.isNaN(t)) {
    return "never";
  }
  const secs = Math.floor((now - t) / 1000);
  if (secs < 5) {
    return "just now";
  }
  if (secs < 60) {
    return `${secs}s ago`;
  }
  const mins = Math.floor(secs / 60);
  if (mins < 60) {
    return `${mins}m ago`;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  return `${Math.floor(hours / 24)}d ago`;
}

/**
 * formatTimestamp renders a timestamp as "2026-11-27 10:00:00 UTC" (stable,
 * sortable, and the same for every viewer), or "" when missing or unparsable.
 */
export function formatTimestamp(iso: string | undefined): string {
  if (!iso) {
    return "";
  }
  const t = Date.parse(iso);
  if (Number.isNaN(t)) {
    return "";
  }
  return new Date(t).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
}
