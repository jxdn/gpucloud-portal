import type { UsageResponse } from "@/api/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { daySeries, usageDelaySeconds, type UsageRange } from "@/lib/usage";
import { UsageChart } from "./UsageChart";
import { UsageTiles } from "./UsageTiles";

/** UsageSummary shows a usage response's totals and its tokens per day. */
export function UsageSummary({ data, range }: { data: UsageResponse; range: UsageRange }) {
  return (
    <>
      <UsageTiles totals={data.totals} />
      <Card className="gap-4">
        <CardHeader>
          <CardTitle className="text-sm">Tokens per day</CardTitle>
        </CardHeader>
        <CardContent>
          {data.totals.requests === 0 ? <NoUsage /> : <UsageChart days={daySeries(data.rows, range)} />}
        </CardContent>
      </Card>
    </>
  );
}

/** NoUsage is the empty state: nothing in the range yet. */
export function NoUsage() {
  return (
    <div className="rounded-lg border border-dashed py-10 text-center">
      <p className="text-sm font-medium">No usage in this range</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Calls to inference endpoints show up here about {usageDelaySeconds} seconds after they finish.
      </p>
    </div>
  );
}
