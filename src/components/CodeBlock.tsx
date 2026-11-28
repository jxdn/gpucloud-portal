import { useRef } from "react";
import { CopyButton } from "@/components/CopyButton";
import { cn } from "@/lib/utils";

/** CodeBlock shows a command or snippet in a monospace box with a copy button. */
export function CodeBlock({ code, className, label }: { code: string; className?: string; label?: string }) {
  const pre = useRef<HTMLPreElement>(null);

  // If the clipboard is blocked, select the text so Ctrl/Cmd+C copies it.
  function selectText() {
    const sel = window.getSelection();
    if (pre.current && sel) {
      sel.selectAllChildren(pre.current);
    }
  }

  return (
    <div className={cn("flex items-start gap-2 rounded-md border bg-slate-950 p-3", className)}>
      <pre
        ref={pre}
        aria-label={label}
        className="min-w-0 flex-1 overflow-x-auto font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-slate-100 selection:bg-blue-500/60"
      >
        {code}
      </pre>
      <CopyButton value={code} onFail={selectText} />
    </div>
  );
}
