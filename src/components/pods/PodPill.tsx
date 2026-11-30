import { Loader2 } from "lucide-react";
import type { Pod } from "@/api/types";
import { podPill, type PodTone } from "@/lib/pods";
import { cn } from "@/lib/utils";

const toneClasses: Record<PodTone, { pill: string; dot: string }> = {
  ok: { pill: "border-emerald-200 bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
  progress: { pill: "border-amber-200 bg-amber-50 text-amber-700", dot: "bg-amber-500" },
  info: { pill: "border-blue-200 bg-blue-50 text-blue-700", dot: "bg-blue-500" },
  idle: { pill: "border-slate-200 bg-slate-100 text-slate-600", dot: "bg-slate-400" },
  error: { pill: "border-red-200 bg-red-50 text-red-700", dot: "bg-red-500" },
};

/** PodPill shows a pod's phase (spec 13 §6); with `withMessage`, Pending and Failed add the hub's message. */
export function PodPill({ pod, withMessage, className }: { pod: Pick<Pod, "phase" | "message">; withMessage?: boolean; className?: string }) {
  const p = podPill(pod.phase);
  const tone = toneClasses[p.tone];
  const message = withMessage && p.showMessage ? pod.message : undefined;
  return (
    <span className={cn("inline-flex min-w-0 max-w-full items-center gap-2", className)}>
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
          tone.pill,
        )}
      >
        {p.spinner ? (
          <Loader2 aria-hidden className="size-3 animate-spin" />
        ) : (
          <span aria-hidden className={cn("size-1.5 rounded-full", tone.dot)} />
        )}
        {p.label}
      </span>
      {message && (
        <span className="min-w-0 truncate text-xs text-muted-foreground" title={message}>
          {message}
        </span>
      )}
    </span>
  );
}
