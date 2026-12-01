// GPU pod billing (spec 13 §10.1): the Usage & cost page's query, price
// lookups and the texts that tell users what they pay for.
import {
  BillingByCluster,
  BillingByDay,
  BillingByModel,
  BillingByMonth,
  BillingByPod,
  BillingByUser,
  PriceKindDisk,
  PriceKindGPU,
  type BillingGroupBy,
  type BillingPrice,
  type BillingPricesResponse,
  type PriceKind,
} from "../api/types.ts";

/** The Stop and Destroy confirmations (spec 13 §10.1). */
export const stopConfirmText =
  "Stopping frees the GPUs and stops GPU charges. The disk (/workspace) is kept and still charged until you destroy the pod.";
export const destroyConfirmText = "Deletes the pod and its disk (/workspace). This cannot be undone. This also stops disk charges.";
export const diskChargeNote =
  "Disk is charged while the pod exists, even when it's stopped. Destroy the pod to stop disk charges.";
export const priceChangeNote = "Prices apply from their effective time. Past charges are never changed.";

/** groupChoices are the Usage & cost group-by chips; period (day or month) is chosen apart. */
export const groupChoices: { value: BillingGroupBy; label: string; admin?: boolean }[] = [
  { value: BillingByUser, label: "User", admin: true },
  { value: BillingByPod, label: "Pod" },
  { value: BillingByModel, label: "Model" },
  { value: BillingByCluster, label: "Cluster" },
];

const groupOrder: BillingGroupBy[] = [BillingByDay, BillingByMonth, BillingByUser, BillingByPod, BillingByCluster, BillingByModel];

/**
 * BillingView is the Usage & cost page's state, kept in the URL: a month
 * (YYYY-MM, in the billing time zone), period rows by day or month, extra
 * groupings, a kind (gpu, disk, or both) and, for admins, a user.
 */
export interface BillingView {
  month: string;
  period: typeof BillingByDay | typeof BillingByMonth;
  by: BillingGroupBy[];
  kind?: PriceKind;
  user?: string;
}

const monthRe = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** monthOf is the YYYY-MM of a time in UTC (the page's default; the hub's own zone decides the rest). */
export function monthOf(t: number | Date): string {
  return new Date(t).toISOString().slice(0, 7);
}

/** nextMonth is the month after m (YYYY-MM). */
export function nextMonth(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
}

/** parseBillingView reads the page URL; unknown values fall back to this month, by month, both kinds. */
export function parseBillingView(p: URLSearchParams, now: number, admin: boolean): BillingView {
  const thisMonth = monthOf(now);
  const m = p.get("month") ?? "";
  const view: BillingView = {
    month: monthRe.test(m) && m <= thisMonth ? m : thisMonth,
    period: p.get("period") === BillingByDay ? BillingByDay : BillingByMonth,
    by: [],
  };
  for (const g of (p.get("by") ?? "").split(",")) {
    const c = groupChoices.find((x) => x.value === g);
    if (c && (admin || !c.admin) && !view.by.includes(c.value)) {
      view.by.push(c.value);
    }
  }
  view.by.sort((a, b) => groupOrder.indexOf(a) - groupOrder.indexOf(b));
  const kind = p.get("kind");
  if (kind === PriceKindGPU || kind === PriceKindDisk) {
    view.kind = kind;
  }
  const user = p.get("user");
  if (admin && user && /^u-[a-z2-7]{10}$/.test(user)) {
    view.user = user;
  }
  return view;
}

/** billingViewToParams writes the view back for the page URL, leaving out defaults. */
export function billingViewToParams(v: BillingView, now: number, extra?: Record<string, string>): URLSearchParams {
  const p = new URLSearchParams(extra);
  if (v.month !== monthOf(now)) {
    p.set("month", v.month);
  }
  if (v.period !== BillingByMonth) {
    p.set("period", v.period);
  }
  if (v.by.length > 0) {
    p.set("by", v.by.join(","));
  }
  if (v.kind) {
    p.set("kind", v.kind);
  }
  if (v.user) {
    p.set("user", v.user);
  }
  return p;
}

/**
 * billingUsageParams is the query of GET /api/v1/billing/usage (and
 * export.csv), with the api.BillingUsageQuery names: from and to are dates
 * (midnight in the hub's billing time zone), to exclusive.
 */
export function billingUsageParams(v: BillingView): URLSearchParams {
  const p = new URLSearchParams({ from: `${v.month}-01`, to: `${nextMonth(v.month)}-01`, by: [v.period, ...v.by].join(",") });
  if (v.kind) {
    p.set("kind", v.kind);
  }
  if (v.user) {
    p.set("user", v.user);
  }
  return p;
}

/** quantityUnit is the unit of a usage row's quantity. */
export function quantityUnit(kind: PriceKind): string {
  return kind === PriceKindDisk ? "GiB-months" : "GPU-hours";
}

/** formatQuantity writes a quantity with 2 decimals. */
export function formatQuantity(q: number): string {
  return q.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function isFor(p: BillingPrice, kind: PriceKind, model?: string): boolean {
  return p.kind === kind && (kind === PriceKindDisk || p.model === model);
}

/** currentPrice is the price in effect for a GPU model, or the disk price (model omitted). */
export function currentPrice(r: BillingPricesResponse | undefined, kind: PriceKind, model?: string): BillingPrice | undefined {
  return (r?.current ?? []).find((p) => isFor(p, kind, model));
}

/** upcomingPrice is the next announced price for a GPU model or the disk, earliest first. */
export function upcomingPrice(r: BillingPricesResponse | undefined, kind: PriceKind, model?: string): BillingPrice | undefined {
  return (r?.upcoming ?? [])
    .filter((p) => isFor(p, kind, model))
    .sort((a, b) => Date.parse(a.effectiveFrom) - Date.parse(b.effectiveFrom))[0];
}

const billingCodeRe = /^[\x20-\x7e]*$/;

/** billingCodeError checks a billing code as the hub does: at most 64 printable ASCII characters. */
export function billingCodeError(code: string, max = 64): string | undefined {
  if (code.length > max) {
    return `At most ${max} characters`;
  }
  if (!billingCodeRe.test(code)) {
    return "Use printable ASCII characters only";
  }
  return undefined;
}

/**
 * effectiveFromISO turns a datetime-local value ("2026-12-24T09:00", the
 * browser's time zone) into RFC 3339 for SetPriceRequest. Empty means now
 * (undefined). A time in the past is an error.
 */
export function effectiveFromISO(local: string, now: number): { iso?: string } | { error: string } {
  if (local === "") {
    return {};
  }
  const t = new Date(local).getTime();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(local) || Number.isNaN(t)) {
    return { error: "Enter a date and time" };
  }
  if (t < now) {
    return { error: "Must not be in the past" };
  }
  return { iso: new Date(t).toISOString() };
}
