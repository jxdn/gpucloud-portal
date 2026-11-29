import { useState } from "react";
import { axisMax, formatCompact, formatCount, labelEvery, shortDay, type DayUsage } from "@/lib/usage";
import { cn } from "@/lib/utils";

const inputColor = "bg-primary";
const outputColor = "bg-sky-300";

/**
 * UsageChart is a stacked daily bar chart of input (bottom) and output (top)
 * tokens, drawn with plain elements: no chart library. Hovering or focusing
 * a bar shows that day's numbers above the chart.
 */
export function UsageChart({ days }: { days: DayUsage[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = axisMax(Math.max(0, ...days.map((d) => d.promptTokens + d.completionTokens)));
  const every = labelEvery(days.length);
  const shown = active !== null ? days[active] : undefined;
  const pct = (n: number) => `${(n / max) * 100}%`;

  return (
    <figure className="grid gap-3" aria-label="Input and output tokens per day (UTC)">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-xs">
        <span className="flex items-center gap-4">
          <Legend color={inputColor} label="Input tokens" />
          <Legend color={outputColor} label="Output tokens" />
        </span>
        <span className="text-muted-foreground tabular-nums" aria-live="polite">
          {shown
            ? `${shortDay(shown.day)}: ${formatCount(shown.promptTokens)} input · ${formatCount(shown.completionTokens)} output · ${formatCount(shown.requests)} requests`
            : "Point at a bar for that day's numbers"}
        </span>
      </figcaption>
      <div className="flex gap-2">
        {/* y axis: 0, half, max */}
        <div aria-hidden className="relative h-48 w-10 shrink-0 text-right text-[10px] text-muted-foreground tabular-nums">
          {[max, max / 2, 0].map((v, i) => (
            <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${i * 50}%` }}>
              {formatCompact(v)}
            </span>
          ))}
        </div>
        <div className="relative h-48 min-w-0 flex-1">
          <div aria-hidden className="absolute inset-x-0 top-0 border-t border-dashed" />
          <div aria-hidden className="absolute inset-x-0 top-1/2 border-t border-dashed" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 border-t" />
          <div className={cn("absolute inset-0 flex items-end", days.length > 60 ? "gap-px" : "gap-1")}>
            {days.map((d, i) => {
              const total = d.promptTokens + d.completionTokens;
              return (
                <div
                  key={d.day}
                  role="img"
                  tabIndex={0}
                  aria-label={`${d.day}: ${formatCount(d.promptTokens)} input tokens, ${formatCount(d.completionTokens)} output tokens`}
                  className={cn(
                    "flex h-full min-w-0 flex-1 flex-col justify-end rounded-t-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                    active === i && "bg-muted/70",
                  )}
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                >
                  {total > 0 && (
                    <div
                      className="flex flex-col overflow-hidden rounded-t-sm"
                      style={{ height: pct(total), minHeight: 2 }}
                    >
                      <div className={outputColor} style={{ flexGrow: d.completionTokens }} />
                      <div className={inputColor} style={{ flexGrow: d.promptTokens }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {/* x axis: at most 10 day labels, under their bars */}
      <div aria-hidden className={cn("flex pl-12 text-[10px] text-muted-foreground", days.length > 60 ? "gap-px" : "gap-1")}>
        {days.map((d, i) => (
          <span key={d.day} className="min-w-0 flex-1 overflow-visible text-center whitespace-nowrap">
            {i % every === 0 ? shortDay(d.day) : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={cn("size-2.5 rounded-sm", color)} />
      {label}
    </span>
  );
}
