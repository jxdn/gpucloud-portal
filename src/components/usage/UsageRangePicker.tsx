import type { UsageRangeState } from "@/hooks/useUsageRange";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { rangePresets, parseRangePreset } from "@/lib/usage";

/** UsageRangePicker picks 7 days, 30 days or a custom range of UTC dates. */
export function UsageRangePicker({ state, idPrefix = "usage" }: { state: UsageRangeState; idPrefix?: string }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-range`} className="text-xs text-muted-foreground">
          Range (UTC days)
        </Label>
        <NativeSelect
          id={`${idPrefix}-range`}
          className="w-40"
          value={state.preset}
          onChange={(e) => state.setPreset(parseRangePreset(e.target.value))}
        >
          {rangePresets.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      {state.preset === "custom" && (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor={`${idPrefix}-from`} className="text-xs text-muted-foreground">
              From
            </Label>
            <Input
              id={`${idPrefix}-from`}
              type="date"
              className="w-40"
              value={state.customFrom}
              max={state.customTo || undefined}
              aria-invalid={state.error ? true : undefined}
              onChange={(e) => state.setCustom(e.target.value, state.customTo)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${idPrefix}-to`} className="text-xs text-muted-foreground">
              To (included)
            </Label>
            <Input
              id={`${idPrefix}-to`}
              type="date"
              className="w-40"
              value={state.customTo}
              min={state.customFrom || undefined}
              aria-invalid={state.error ? true : undefined}
              onChange={(e) => state.setCustom(state.customFrom, e.target.value)}
            />
          </div>
          {state.error && <p className="pb-2 text-sm text-red-700">{state.error}</p>}
        </>
      )}
    </div>
  );
}
