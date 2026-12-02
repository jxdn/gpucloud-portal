import { Link } from "react-router";
import { useSystemStatus, useUsage } from "@/api/queries";
import { UsageByDay } from "@/api/types";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Loading } from "@/components/Spinner";
import { useUsageRange } from "@/hooks/useUsageRange";
import { meteringState } from "@/lib/usage";
import { MeteringOff, MeteringWarning } from "./MeteringNotice";
import { UsageRangePicker } from "./UsageRangePicker";
import { UsageSummary } from "./UsageSummary";
import { useAreaPath } from "@/hooks/useArea";

/**
 * EndpointUsage is the Usage tab of an endpoint (spec 12 §5): the same tiles
 * and chart as the Usage page, for this endpoint only. Non-admins see their
 * own calls (the hub enforces it).
 */
export function EndpointUsage({ endpointId, admin }: { endpointId: string; admin: boolean }) {
  const ap = useAreaPath();
  const status = useSystemStatus();
  const metering = meteringState(status.data);
  const rangeState = useUsageRange();
  const range = rangeState.range;
  const usage = useUsage(
    { from: range?.from ?? "", to: range?.to ?? "", groupBy: [UsageByDay], endpointId },
    // Wait for the status so a hub without the add-on gets no usage call.
    { enabled: range !== undefined && !status.isPending && metering !== "off" },
  );

  if (metering === "off") {
    return <MeteringOff />;
  }
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <MeteringWarning state={metering} message={status.data?.litellm.message} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <UsageRangePicker state={rangeState} idPrefix="endpoint-usage" />
        <p className="pb-2 text-xs text-muted-foreground">
          {admin ? "Every user's calls to this endpoint." : "Your calls to this endpoint."}{" "}
          <Link to={ap("/usage")} className="text-primary hover:underline">
            All usage
          </Link>
        </p>
      </div>
      {usage.isError && <ErrorAlert error={usage.error} title="Could not load usage" />}
      {range && usage.data ? <UsageSummary data={usage.data} range={range} /> : !usage.isError && range && <Loading />}
    </div>
  );
}
