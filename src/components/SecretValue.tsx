import { useRef } from "react";
import { TriangleAlert } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";

/**
 * SecretValue shows a secret the hub returns only once (a new API token, a
 * temporary password) with a copy button and a warning. The value lives only
 * in the caller's state; it is never stored or logged.
 */
export function SecretValue({ value, label, warning }: { value: string; label: string; warning: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex items-center gap-2">
        <input
          ref={ref}
          readOnly
          value={value}
          aria-label={label}
          spellCheck={false}
          autoComplete="off"
          onFocus={(e) => e.currentTarget.select()}
          className="h-9 min-w-0 flex-1 rounded-md border bg-muted px-3 font-mono text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
        <CopyButton value={value} onFail={() => ref.current?.select()} />
      </div>
      <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
        {warning}
      </p>
    </div>
  );
}
