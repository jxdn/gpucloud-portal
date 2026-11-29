import { useSearchParams } from "react-router";
import { useNow } from "@/hooks/useNow";
import { addDays, customRange, parseRangePreset, presetRange, type RangePreset, type UsageRange } from "@/lib/usage";

export interface UsageRangeState {
  preset: RangePreset;
  /** The custom range inputs, inclusive dates (2026-11-29), as in the URL. */
  customFrom: string;
  customTo: string;
  /** The range to query, or undefined while the custom inputs are invalid. */
  range: UsageRange | undefined;
  /** Why the custom inputs are invalid. */
  error: string | undefined;
  setPreset(p: RangePreset): void;
  setCustom(from: string, to: string): void;
}

/**
 * useUsageRange keeps the usage range in the URL (?range=7d|30d|custom, with
 * from/to for custom, both inclusive), so a view can be shared. Other query
 * parameters (the endpoint page's tab) are kept. Presets end today (UTC); the
 * day rolls over without a reload.
 */
export function useUsageRange(): UsageRangeState {
  const now = useNow(60_000);
  const [params, setParams] = useSearchParams();
  const preset = parseRangePreset(params.get("range"));
  const customFrom = params.get("from") ?? "";
  const customTo = params.get("to") ?? "";

  let range: UsageRange | undefined;
  let error: string | undefined;
  if (preset === "custom") {
    const r = customRange(customFrom, customTo);
    if ("error" in r) {
      error = r.error;
    } else {
      range = r;
    }
  } else {
    range = presetRange(preset === "30d" ? 30 : 7, now);
  }

  function update(patch: Record<string, string | null>) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v === null) {
            next.delete(k);
          } else {
            next.set(k, v);
          }
        }
        return next;
      },
      { replace: true },
    );
  }

  return {
    preset,
    customFrom,
    customTo,
    range,
    error,
    setPreset(p) {
      if (p === "custom") {
        // Start from the range on screen.
        const r = range ?? presetRange(7, now);
        update({ range: "custom", from: customFrom || r.from, to: customTo || addDays(r.to, -1) });
      } else {
        update({ range: p === "7d" ? null : p, from: null, to: null });
      }
    },
    setCustom(from, to) {
      update({ range: "custom", from, to });
    },
  };
}
