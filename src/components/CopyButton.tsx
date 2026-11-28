import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CopyState = "idle" | "copied" | "failed";

/**
 * CopyButton copies `value` to the clipboard. The Clipboard API needs a secure
 * context, which the portal always is (HTTPS, or localhost in dev). If the
 * browser still refuses, the button says so and calls `onFail`, which can
 * select the text so the user can copy it by hand.
 */
export function CopyButton({
  value,
  label = "Copy",
  className,
  onFail,
}: {
  value: string;
  label?: string;
  className?: string;
  onFail?: () => void;
}) {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state === "idle") {
      return;
    }
    const t = window.setTimeout(() => setState("idle"), state === "failed" ? 4_000 : 2_000);
    return () => window.clearTimeout(t);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
      onFail?.();
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={copy}
      className={cn("shrink-0", className)}
      title={state === "failed" ? "The browser blocked the clipboard. Select the text and copy it." : undefined}
    >
      {state === "copied" ? <Check className="text-emerald-600" /> : <Copy />}
      <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label}</span>
    </Button>
  );
}
