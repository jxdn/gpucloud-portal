// Token usage (spec 12 §4, §5): date ranges, the day series for the chart,
// the per-dimension table, and number formatting. Usage is counted per UTC
// day; `to` is exclusive in the API, inclusive in the portal's date inputs.
import {
  UsageByEndpoint,
  UsageByModel,
  UsageByToken,
  UsageByUser,
  type SystemStatus,
  type UsageCounters,
  type UsageGroupBy,
  type UsageRow,
} from "../api/types.ts";

const dayMs = 24 * 60 * 60 * 1000;

/** maxUsageDays is the longest range the hub accepts (api.MaxUsageRange). */
export const maxUsageDays = 400;

/** usageRefetchMs: usage pages refresh every 15 s while the tab is visible. */
export const usageRefetchMs = 15_000;

/** usageDelaySeconds is about how long a call takes to show up in usage (LiteLLM writes in batches). */
export const usageDelaySeconds = 10;

export type RangePreset = "7d" | "30d" | "custom";
export const rangePresets: { value: RangePreset; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "custom", label: "Custom" },
];

export function parseRangePreset(v: string | null): RangePreset {
  return v === "30d" || v === "custom" ? v : "7d";
}

/** UsageRange is a resolved range: `from` inclusive, `to` exclusive, both UTC dates (2026-11-29). */
export interface UsageRange {
  from: string;
  to: string;
}

/** dayString formats t as its UTC date, 2026-11-29. */
export function dayString(t: number | Date): string {
  return new Date(t).toISOString().slice(0, 10);
}

/** parseDay reads a 2026-11-29 date as midnight UTC (ms), or undefined. */
export function parseDay(s: string | null | undefined): number | undefined {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return undefined;
  }
  const t = Date.parse(`${s}T00:00:00Z`);
  // Date.parse rolls 2026-02-30 over; only accept dates that round-trip.
  return Number.isNaN(t) || dayString(t) !== s ? undefined : t;
}

/** addDays adds n days to a 2026-11-29 date. */
export function addDays(day: string, n: number): string {
  const t = parseDay(day);
  if (t === undefined) {
    throw new Error(`addDays: bad date ${day}`);
  }
  return dayString(t + n * dayMs);
}

/** presetRange is the last `days` UTC days, today included. */
export function presetRange(days: number, now: number): UsageRange {
  const today = dayString(now);
  return { from: addDays(today, 1 - days), to: addDays(today, 1) };
}

/**
 * customRange checks the custom range inputs, both inclusive dates. It
 * returns the range (to made exclusive), or an error message for the form.
 */
export function customRange(from: string, to: string): UsageRange | { error: string } {
  const f = parseDay(from);
  const t = parseDay(to);
  if (f === undefined || t === undefined) {
    return { error: "Pick a start and an end date." };
  }
  if (t < f) {
    return { error: "The end date is before the start date." };
  }
  if ((t - f) / dayMs + 1 > maxUsageDays) {
    return { error: `Pick at most ${maxUsageDays} days.` };
  }
  return { from, to: addDays(to, 1) };
}

/** rangeDays lists every date of a range, oldest first. */
export function rangeDays(r: UsageRange): string[] {
  const out: string[] = [];
  for (let d = r.from; d < r.to && out.length <= maxUsageDays; d = addDays(d, 1)) {
    out.push(d);
  }
  return out;
}

/** DayUsage is one bar of the chart. */
export interface DayUsage {
  day: string;
  requests: number;
  promptTokens: number;
  completionTokens: number;
}

/**
 * daySeries sums rows by day over every day of the range: days without usage
 * are zero bars, so the chart's x axis is the whole range.
 */
export function daySeries(rows: UsageRow[], r: UsageRange): DayUsage[] {
  const byDay = new Map<string, DayUsage>(
    rangeDays(r).map((day) => [day, { day, requests: 0, promptTokens: 0, completionTokens: 0 }]),
  );
  for (const row of rows) {
    const d = row.day ? byDay.get(row.day) : undefined;
    if (d) {
      d.requests += row.requests;
      d.promptTokens += row.promptTokens;
      d.completionTokens += row.completionTokens;
    }
  }
  return [...byDay.values()];
}

/** UsageDimension is what the table groups by: endpoint, model, token or user (admins only). */
export type UsageDimension = UsageGroupBy;

export interface DimensionOption {
  value: UsageDimension;
  /** Column header and select option. */
  label: string;
  /** Table title. */
  title: string;
}

export function dimensionOptions(admin: boolean): DimensionOption[] {
  const opts: DimensionOption[] = [
    { value: UsageByEndpoint, label: "Endpoint", title: "By endpoint" },
    { value: UsageByModel, label: "Model", title: "By model" },
    { value: UsageByToken, label: "API token", title: "By API token" },
  ];
  if (admin) {
    opts.push({ value: UsageByUser, label: "User", title: "By user" });
  }
  return opts;
}

export function parseDimension(v: string | null, admin: boolean): UsageDimension {
  return dimensionOptions(admin).find((o) => o.value === v)?.value ?? UsageByEndpoint;
}

/** UsageGroup is one row of the usage table: one endpoint, model, token or user over the whole range. */
export interface UsageGroup extends UsageCounters {
  key: string;
  label: string;
  /** Second line: the cluster of an endpoint, the owner of a token. */
  detail?: string;
  /** In-portal link, for an endpoint that still exists. */
  href?: string;
  /** The endpoint, token or user no longer exists; only its ID is known. */
  deleted?: boolean;
}

// groupKey identifies a row's group. Portal (session) calls have no token
// ID: they are one group per user.
function groupKey(row: UsageRow, dim: UsageGroupBy): string {
  switch (dim) {
    case UsageByEndpoint:
      return row.endpointId ?? "";
    case UsageByModel:
      return row.model ?? "";
    case UsageByUser:
      return row.userId ?? "";
    case UsageByToken:
      return row.tokenId || `session:${row.userId ?? ""}`;
    default:
      return "";
  }
}

function describe(
  row: UsageRow,
  dim: UsageGroupBy,
  key: string,
  showCluster: boolean,
): Omit<UsageGroup, keyof UsageCounters> {
  switch (dim) {
    case UsageByEndpoint: {
      const id = row.endpointId ?? "";
      if (!row.endpointName) {
        return { key, label: id || "Unknown endpoint", deleted: true };
      }
      return {
        key,
        label: row.endpointName,
        detail: showCluster ? row.clusterName || row.clusterId : undefined,
        href: `/inference/${encodeURIComponent(id)}`,
      };
    }
    case UsageByModel:
      return { key, label: row.model || "Unknown model" };
    case UsageByUser:
      return row.username ? { key, label: row.username } : { key, label: row.userId || "Unknown user", deleted: true };
    case UsageByToken: {
      const owner = row.username || row.userId;
      if (!row.tokenId) {
        return { key, label: "Portal (signed in)", detail: owner };
      }
      return row.tokenName
        ? { key, label: row.tokenName, detail: owner }
        : { key, label: row.tokenId, detail: owner, deleted: true };
    }
    default:
      return { key, label: key };
  }
}

/**
 * groupRows sums rows (grouped by day and `dim`, or by `dim` alone) into one
 * row per endpoint, model, token or user, most tokens first. Without
 * `showCluster` (a role that sees no clusters), endpoints have no cluster line.
 */
export function groupRows(rows: UsageRow[], dim: UsageDimension, opts: { showCluster?: boolean } = {}): UsageGroup[] {
  const showCluster = opts.showCluster ?? true;
  const groups = new Map<string, UsageGroup>();
  for (const row of rows) {
    const key = groupKey(row, dim);
    let g = groups.get(key);
    if (!g) {
      g = { ...describe(row, dim, key, showCluster), requests: 0, errors: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0 };
      groups.set(key, g);
    }
    g.requests += row.requests;
    g.errors += row.errors;
    g.promptTokens += row.promptTokens;
    g.completionTokens += row.completionTokens;
    g.totalTokens += row.totalTokens;
  }
  return [...groups.values()].sort((a, b) => b.totalTokens - a.totalTokens || a.label.localeCompare(b.label));
}

const exact = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/** formatCount renders 1234567 as "1,234,567". */
export function formatCount(n: number): string {
  return exact.format(n);
}

/** formatCompact renders 1234567 as "1.2M", for chart axes. */
export function formatCompact(n: number): string {
  return compact.format(n);
}

/**
 * axisMax rounds the tallest bar up to a "nice" value (1, 2, 2.5 or 5 times
 * a power of ten) so the chart's grid lines fall on round numbers.
 */
export function axisMax(max: number): number {
  if (max <= 0) {
    return 1;
  }
  const pow = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * pow >= max) {
      return step * pow;
    }
  }
  return 10 * pow;
}

/** shortDay renders 2026-11-29 as "Nov 29" (UTC). */
export function shortDay(day: string): string {
  const t = parseDay(day);
  if (t === undefined) {
    return day;
  }
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** labelEvery returns n so that every nth bar is labelled, for at most `max` labels. */
export function labelEvery(bars: number, max = 10): number {
  return Math.max(1, Math.ceil(bars / max));
}

/**
 * MeteringState is what the usage views show (spec 12 §5): "off" when the
 * LiteLLM add-on is not installed, "unhealthy" with a warning, "on", or
 * "unknown" while the status loads or when the hub can't say.
 */
export type MeteringState = "unknown" | "off" | "unhealthy" | "on";

export function meteringState(s: SystemStatus | undefined): MeteringState {
  if (!s?.litellm) {
    return "unknown";
  }
  if (!s.litellm.enabled) {
    return "off";
  }
  return s.litellm.healthy ? "on" : "unhealthy";
}
