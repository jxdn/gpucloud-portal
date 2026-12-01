// Money for GPU pod billing (spec 13 §10.1). The hub counts in micros (a
// millionth of the currency unit) and cents. Everything here is integer or
// BigInt maths; Intl only supplies the currency symbol and digit grouping.
import { DiskMonthHours, MaxPriceMicros, MicrosPerCent, MicrosPerUnit } from "../api/types.ts";

const symbols = new Map<string, string>();

/** currencySymbol is "$" for USD (en-US); an unknown code is used as is. */
export function currencySymbol(currency: string): string {
  let s = symbols.get(currency);
  if (s === undefined) {
    try {
      s = new Intl.NumberFormat("en-US", { style: "currency", currency }).formatToParts(0).find((p) => p.type === "currency")?.value ?? currency;
    } catch {
      s = currency ? `${currency} ` : "";
    }
    symbols.set(currency, s);
  }
  return s;
}

const group = new Intl.NumberFormat("en-US");

// roundDiv divides a by b (b > 0), rounding half away from zero.
function roundDiv(a: bigint, b: bigint): bigint {
  const q = a / b;
  const r = a % b;
  if (r === 0n) {
    return q;
  }
  const twice = (r < 0n ? -r : r) * 2n;
  return twice >= b ? q + (a < 0n ? -1n : 1n) : q;
}

function fixed(units: bigint, decimals: number, currency: string): string {
  const neg = units < 0n;
  const abs = neg ? -units : units;
  const scale = 10n ** BigInt(decimals);
  const whole = abs / scale;
  const frac = (abs % scale).toString().padStart(decimals, "0");
  return `${neg ? "-" : ""}${currencySymbol(currency)}${group.format(whole)}${decimals > 0 ? `.${frac}` : ""}`;
}

/**
 * formatMicros writes micros in cents ($2.50). A non-zero amount under a cent
 * shows up to 4 decimals ($0.0014), so a disk's hourly price isn't $0.00.
 */
export function formatMicros(micros: number | bigint, currency = "USD"): string {
  const m = BigInt(micros);
  const abs = m < 0n ? -m : m;
  if (abs !== 0n && abs < BigInt(MicrosPerCent)) {
    const tenThousandths = roundDiv(m, 100n);
    let s = fixed(tenThousandths, 4, currency);
    while (s.endsWith("0") && !/\.\d{2}$/.test(s)) {
      s = s.slice(0, -1);
    }
    return s;
  }
  return fixed(roundDiv(m, BigInt(MicrosPerCent)), 2, currency);
}

/** formatCents writes cents ($12.34). */
export function formatCents(cents: number | bigint, currency = "USD"): string {
  return fixed(BigInt(cents), 2, currency);
}

/**
 * parseDollarsToMicros reads "2.50" as 2500000 micros with a string parse, no
 * float maths. It refuses negatives, more than 6 decimals and amounts above
 * the hub's MaxPriceMicros. A leading "$" and spaces are allowed.
 */
export function parseDollarsToMicros(input: string): { micros: number } | { error: string } {
  const s = input.trim().replace(/^\$\s*/, "").replaceAll(",", "");
  if (s === "") {
    return { error: "Enter a price" };
  }
  if (s.startsWith("-")) {
    return { error: "A price can't be negative" };
  }
  const m = /^(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (m[1] === "" && (m[2] ?? "") === "")) {
    return { error: "Enter a number like 2.50" };
  }
  const frac = m[2] ?? "";
  if (frac.length > 6) {
    return { error: "At most 6 decimals" };
  }
  const micros = BigInt(m[1] || "0") * BigInt(MicrosPerUnit) + BigInt(frac.padEnd(6, "0") || "0");
  if (micros > BigInt(MaxPriceMicros)) {
    return { error: `At most ${formatMicros(MaxPriceMicros)}` };
  }
  return { micros: Number(micros) };
}

/** microsToDollars writes micros back as a plain decimal ("2.5", "0.000001") for an input field. */
export function microsToDollars(micros: number): string {
  const m = BigInt(micros);
  const whole = m / BigInt(MicrosPerUnit);
  const frac = (m % BigInt(MicrosPerUnit)).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

/** diskPerHourMicros is gib × price per GiB-month / 730, rounded to a micro at the end (display only). */
export function diskPerHourMicros(gib: number, pricePerGiBMonthMicros: number): number {
  return Number(roundDiv(BigInt(Math.max(0, Math.floor(gib))) * BigInt(pricePerGiBMonthMicros), BigInt(DiskMonthHours)));
}

/**
 * hourlyEstimateMicros is the create summary's ≈ $/h: gpus × the GPU-hour
 * price + the disk's hourly share. Undefined prices count as 0; `priced`
 * says whether both were set.
 */
export function hourlyEstimateMicros(
  gpus: number,
  gpuPricePerHourMicros: number | undefined,
  diskGiB: number,
  diskPricePerGiBMonthMicros: number | undefined,
): { micros: number; priced: boolean } {
  const gpu = BigInt(Math.max(0, Math.floor(gpus))) * BigInt(gpuPricePerHourMicros ?? 0);
  const disk = BigInt(diskPerHourMicros(diskGiB, diskPricePerGiBMonthMicros ?? 0));
  return { micros: Number(gpu + disk), priced: gpuPricePerHourMicros !== undefined && diskPricePerGiBMonthMicros !== undefined };
}
