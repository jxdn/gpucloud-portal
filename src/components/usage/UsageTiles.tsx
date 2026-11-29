import type { ReactNode } from "react";
import type { UsageCounters } from "@/api/types";
import { Card } from "@/components/ui/card";
import { formatCount } from "@/lib/usage";

/** UsageTiles shows the range's totals: requests (with errors), input and output tokens. */
export function UsageTiles({ totals }: { totals: UsageCounters }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Tile
        label="Requests"
        value={totals.requests}
        note={
          totals.errors > 0 ? (
            <span className="text-red-700">
              {formatCount(totals.errors)} failed
            </span>
          ) : (
            "No errors"
          )
        }
      />
      <Tile label="Input tokens" value={totals.promptTokens} note="Prompt" />
      <Tile label="Output tokens" value={totals.completionTokens} note="Completion" />
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: number; note: ReactNode }) {
  return (
    <Card className="gap-1 px-5 py-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{formatCount(value)}</p>
      <p className="text-xs text-muted-foreground">{note}</p>
    </Card>
  );
}
