import { useSearchParams } from "react-router";
import { Download } from "lucide-react";
import { useUsers } from "@/api/authQueries";
import { usageExportPath, type UsageParams } from "@/api/paths";
import { useSystemStatus, useUsage } from "@/api/queries";
import { UsageByDay } from "@/api/types";
import { ErrorAlert } from "@/components/ErrorAlert";
import { PageHeader } from "@/components/PageHeader";
import { Loading } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { MeteringOff, MeteringWarning } from "@/components/usage/MeteringNotice";
import { UsageRangePicker } from "@/components/usage/UsageRangePicker";
import { UsageSummary } from "@/components/usage/UsageSummary";
import { UsageTable } from "@/components/usage/UsageTable";
import { useMe } from "@/hooks/useMe";
import { useUsageRange } from "@/hooks/useUsageRange";
import { can } from "@/lib/roles";
import { dimensionOptions, groupRows, meteringState, parseDimension } from "@/lib/usage";
import { cn } from "@/lib/utils";

/**
 * UsagePage is /usage (spec 12 §5): token usage of inference calls over a
 * range of UTC days. Viewers and operators see their own calls (the hub
 * enforces it); admins see everyone's and can filter by user. One request
 * grouped by day and the table's dimension feeds the tiles, the chart and
 * the table. Range, dimension and user live in the URL.
 */
export function UsagePage() {
  const me = useMe();
  const admin = can(me.data?.role, "allUsage");
  // A user sees no clusters: endpoint rows show no cluster name.
  const showCluster = can(me.data?.role, "viewInfrastructure");
  const [params, setParams] = useSearchParams();
  const rangeState = useUsageRange();
  const dim = parseDimension(params.get("by"), admin);
  const userId = admin ? (params.get("user") ?? "") : "";
  const status = useSystemStatus();
  const metering = meteringState(status.data);
  const users = useUsers(admin);

  const range = rangeState.range;
  const query: UsageParams | undefined = range && {
    from: range.from,
    to: range.to,
    groupBy: [UsageByDay, dim],
    userId: userId || undefined,
  };
  const usage = useUsage(query ?? { from: "", to: "", groupBy: [] }, {
    // Wait for the status so a hub without the add-on gets no usage call.
    enabled: query !== undefined && !status.isPending && metering !== "off",
    keepPrevious: true,
  });

  function setParam(k: string, v: string, def: string) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === def) {
          next.delete(k);
        } else {
          next.set(k, v);
        }
        return next;
      },
      { replace: true },
    );
  }

  const dimOption = dimensionOptions(admin).find((o) => o.value === dim) ?? dimensionOptions(admin)[0];

  return (
    <>
      <PageHeader
        title="Usage"
        description={
          admin
            ? "Tokens counted for inference calls through this hub, per UTC day. As an admin you see every user's calls."
            : "Tokens counted for your inference calls through this hub (API tokens and Try it), per UTC day."
        }
        actions={
          metering !== "off" &&
          query && (
            <Button asChild variant="outline" size="sm">
              <a href={usageExportPath(query)} download>
                <Download /> Download CSV
              </a>
            </Button>
          )
        }
      />
      {metering === "off" ? (
        <MeteringOff />
      ) : (
        <div className="flex min-w-0 flex-col gap-6">
          <MeteringWarning state={metering} message={status.data?.litellm.message} />
          <div className="flex flex-wrap items-end gap-3">
            <UsageRangePicker state={rangeState} />
            {admin && (
              <div className="grid gap-1.5">
                <Label htmlFor="usage-user" className="text-xs text-muted-foreground">
                  User
                </Label>
                <NativeSelect
                  id="usage-user"
                  className="w-56"
                  value={userId}
                  onChange={(e) => setParam("user", e.target.value, "")}
                >
                  <option value="">All users</option>
                  {userId && !users.data?.some((u) => u.id === userId) && <option value={userId}>{userId}</option>}
                  {(users.data ?? []).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.providerId}:{u.username}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
          </div>
          {usage.isError && <ErrorAlert error={usage.error} title="Could not load usage" />}
          {!range ? null : usage.data ? (
            <div className={cn("flex min-w-0 flex-col gap-6 transition-opacity", usage.isPlaceholderData && "opacity-60")}>
              <UsageSummary data={usage.data} range={range} />
              <Card className="gap-4">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                  <CardTitle className="text-sm">{dimOption.title}</CardTitle>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="usage-by" className="text-xs text-muted-foreground">
                      Group by
                    </Label>
                    <NativeSelect
                      id="usage-by"
                      className="w-36"
                      value={dim}
                      onChange={(e) => setParam("by", e.target.value, "endpoint")}
                    >
                      {dimensionOptions(admin).map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                </CardHeader>
                <CardContent>
                  {usage.data.rows.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">No calls in this range.</p>
                  ) : (
                    <UsageTable groups={groupRows(usage.data.rows, dim, { showCluster })} nameHeader={dimOption.label} />
                  )}
                </CardContent>
              </Card>
            </div>
          ) : (
            !usage.isError && <Loading />
          )}
        </div>
      )}
    </>
  );
}
