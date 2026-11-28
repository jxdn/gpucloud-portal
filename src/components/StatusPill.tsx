import { cn } from "@/lib/utils";
import { statusTone, type StatusTone } from "@/lib/status";

const toneClasses: Record<StatusTone, { pill: string; dot: string }> = {
  ok: { pill: "border-emerald-200 bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
  progress: { pill: "border-amber-200 bg-amber-50 text-amber-700", dot: "bg-amber-500" },
  idle: { pill: "border-slate-200 bg-slate-100 text-slate-600", dot: "bg-slate-400" },
  error: { pill: "border-red-200 bg-red-50 text-red-700", dot: "bg-red-500" },
};

/** StatusPill shows a cluster status or endpoint phase as a coloured pill. */
export function StatusPill({ status, className }: { status: string; className?: string }) {
  const tone = toneClasses[statusTone(status)];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        tone.pill,
        className,
      )}
    >
      <span aria-hidden className={cn("size-1.5 rounded-full", tone.dot)} />
      {status}
    </span>
  );
}
