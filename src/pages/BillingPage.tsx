import { useSearchParams } from "react-router";
import { Download } from "lucide-react";
import { useUsers } from "@/api/authQueries";
import { useBillingUsage, useStatement } from "@/api/billingQueries";
import { billingUsagePath } from "@/api/paths";
import { BillingByCluster, BillingByDay, BillingByModel, BillingByMonth, BillingByPod, BillingByUser, PriceKindDisk, PriceKindGPU, type BillingUsageResponse, type Statement } from "@/api/types";
import { ErrorAlert } from "@/components/ErrorAlert";
import { PageHeader } from "@/components/PageHeader";
import { Loading } from "@/components/Spinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/hooks/useMe";
import { useNow } from "@/hooks/useNow";
import {
  billingUsageParams,
  billingViewToParams,
  formatQuantity,
  groupChoices,
  monthOf,
  parseBillingView,
  quantityUnit,
  type BillingView,
} from "@/lib/billing";
import { formatCents, formatMicros } from "@/lib/money";
import { can } from "@/lib/roles";
import { cn } from "@/lib/utils";

/**
 * BillingPage is /billing, "Usage & cost" (spec 13 §10.1): GPU-hours and
 * disk GiB-months of GPU pods and what they cost, grouped like the token
 * Usage page, with a CSV export, and monthly statements. Users see their own;
 * admins everyone's, with a user filter and billing codes.
 */
export function BillingPage() {
  const me = useMe();
  const admin = can(me.data?.role, "allBilling");
  const now = useNow(60_000);
  const [params, setParams] = useSearchParams();
  const view = parseBillingView(params, now, admin);
  const tab = params.get("tab") === "statements" ? "statements" : "usage";

  function setView(patch: Partial<BillingView>) {
    setParams(billingViewToParams({ ...view, ...patch }, now, tab === "statements" ? { tab } : undefined), { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Usage & cost"
        description={
          admin
            ? "GPU-hours and disk of GPU pods and what they cost. As an admin you see every user's."
            : "GPU-hours and disk of your GPU pods and what they cost."
        }
      />
      <Tabs value={tab} onValueChange={(t) => setParams(billingViewToParams(view, now, t === "statements" ? { tab: t } : undefined), { replace: true })}>
        <TabsList>
          <TabsTrigger value="usage">Usage</TabsTrigger>
          <TabsTrigger value="statements">Statements</TabsTrigger>
        </TabsList>
        <TabsContent value="usage">
          <UsageTab view={view} setView={setView} admin={admin} now={now} />
        </TabsContent>
        <TabsContent value="statements">
          <StatementsTab month={view.month} setMonth={(month) => setView({ month })} admin={admin} now={now} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function MonthField({ id, value, now, onChange }: { id: string; value: string; now: number; onChange: (m: string) => void }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        Month
      </Label>
      <Input id={id} type="month" className="w-40" value={value} max={monthOf(now)} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </div>
  );
}

function UsageTab({ view, setView, admin, now }: { view: BillingView; setView: (p: Partial<BillingView>) => void; admin: boolean; now: number }) {
  const query = billingUsageParams(view);
  const usage = useBillingUsage(query);
  const users = useUsers(admin);

  function toggle(g: (typeof groupChoices)[number]["value"]) {
    setView({ by: view.by.includes(g) ? view.by.filter((x) => x !== g) : [...view.by, g] });
  }

  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <MonthField id="b-month" value={view.month} now={now} onChange={(month) => setView({ month })} />
        <div className="grid gap-1.5">
          <span className="text-xs text-muted-foreground">Rows per</span>
          <div className="flex rounded-md border p-0.5" role="group" aria-label="Rows per">
            {[BillingByMonth, BillingByDay].map((p) => (
              <Button key={p} size="sm" variant={view.period === p ? "secondary" : "ghost"} aria-pressed={view.period === p} onClick={() => setView({ period: p as BillingView["period"] })}>
                {p === BillingByDay ? "Day" : "Month"}
              </Button>
            ))}
          </div>
        </div>
        <div className="grid gap-1.5">
          <span className="text-xs text-muted-foreground">Group by</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Group by">
            {groupChoices
              .filter((c) => admin || !c.admin)
              .map((c) => (
                <Button key={c.value} size="sm" variant={view.by.includes(c.value) ? "default" : "outline"} aria-pressed={view.by.includes(c.value)} onClick={() => toggle(c.value)}>
                  {c.label}
                </Button>
              ))}
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="b-kind" className="text-xs text-muted-foreground">
            Kind
          </Label>
          <NativeSelect id="b-kind" className="w-36" value={view.kind ?? ""} onChange={(e) => setView({ kind: e.target.value || undefined })}>
            <option value="">GPU and disk</option>
            <option value={PriceKindGPU}>GPU</option>
            <option value={PriceKindDisk}>Disk</option>
          </NativeSelect>
        </div>
        {admin && (
          <div className="grid gap-1.5">
            <Label htmlFor="b-user" className="text-xs text-muted-foreground">
              User
            </Label>
            <NativeSelect id="b-user" className="w-44" value={view.user ?? ""} onChange={(e) => setView({ user: e.target.value || undefined })}>
              <option value="">Everyone</option>
              {users.data?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.username}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
        <Button asChild variant="outline" size="sm" className="ml-auto">
          <a href={billingUsagePath(query, true)} download>
            <Download /> Download CSV
          </a>
        </Button>
      </div>
      {usage.isError && <ErrorAlert title="Could not load usage" error={usage.error} />}
      {usage.isPending ? <Loading /> : usage.data && <UsageTable data={usage.data} admin={admin} dim={usage.isPlaceholderData} />}
    </div>
  );
}

function UsageTable({ data, admin, dim }: { data: BillingUsageResponse; admin: boolean; dim: boolean }) {
  const by = new Set(data.by);
  const showUser = admin && by.has(BillingByUser);
  const cols = [
    by.has(BillingByDay) || by.has(BillingByMonth) ? "period" : "",
    showUser ? "user" : "",
    showUser ? "code" : "",
    by.has(BillingByPod) ? "pod" : "",
    by.has(BillingByCluster) ? "cluster" : "",
    "kind",
    by.has(BillingByModel) || by.has(BillingByPod) ? "model" : "",
  ].filter(Boolean);
  const head: Record<string, string> = { period: "Period", user: "User", code: "Billing code", pod: "Pod", cluster: "Cluster", kind: "Kind", model: "Model" };
  return (
    <Card className={cn("py-0 shadow-none transition-opacity", dim && "opacity-60")}>
      {data.rows.length === 0 ? (
        <CardContent className="py-10 text-center text-sm text-muted-foreground">No GPU pod usage in this period.</CardContent>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              {cols.map((c) => (
                <TableHead key={c}>{head[c]}</TableHead>
              ))}
              <TableHead className="text-right">Quantity (GPU-hours / GiB-months)</TableHead>
              <TableHead className="text-right">Cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((r, i) => (
              <TableRow key={i}>
                {cols.map((c) => (
                  <TableCell key={c} className={c === "code" ? "font-mono text-xs" : undefined}>
                    {c === "period" && r.period}
                    {c === "user" && (r.userName || r.userId)}
                    {c === "code" && (r.billingCode || "—")}
                    {c === "pod" && (r.podName || r.podId)}
                    {c === "cluster" && (r.clusterName || r.clusterId)}
                    {c === "kind" && (r.kind === PriceKindDisk ? "Disk" : "GPU")}
                    {c === "model" && (r.model || "—")}
                  </TableCell>
                ))}
                <TableCell className="text-right tabular-nums">
                  {formatQuantity(r.quantity)} <span className="text-xs text-muted-foreground">{quantityUnit(r.kind)}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.unpriced && (
                    <Badge variant="outline" className="mr-2 border-amber-300 text-amber-800" title="Part of this had no price in effect and counts as 0.">
                      no price
                    </Badge>
                  )}
                  {formatMicros(r.costMicros, data.currency)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={cols.length + 1} className="font-medium">
                Total
              </TableCell>
              <TableCell className="text-right font-semibold tabular-nums">{formatMicros(data.totalCostMicros, data.currency)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      )}
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">Periods are in {data.timeZone}. Costs are rounded to cents for display.</p>
    </Card>
  );
}

function StatementsTab({ month, setMonth, admin, now }: { month: string; setMonth: (m: string) => void; admin: boolean; now: number }) {
  const st = useStatement(month);
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <MonthField id="s-month" value={month} now={now} onChange={setMonth} />
        {st.data && (
          <Badge variant="outline" className={st.data.final ? "border-emerald-300 text-emerald-800" : "border-amber-300 text-amber-800"}>
            {st.data.final ? "final" : "in progress"}
          </Badge>
        )}
      </div>
      {st.isError && <ErrorAlert title="Could not load the statement" error={st.error} />}
      {st.isPending ? <Loading /> : st.data && <StatementTable st={st.data} admin={admin} />}
    </div>
  );
}

function StatementTable({ st, admin }: { st: Statement; admin: boolean }) {
  return (
    <Card className="py-0 shadow-none">
      {st.users.length === 0 ? (
        <CardContent className="py-10 text-center text-sm text-muted-foreground">No charges in {st.month}.</CardContent>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              {admin && <TableHead>Billing code</TableHead>}
              <TableHead className="text-right">GPU</TableHead>
              <TableHead className="text-right">Disk</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {st.users.map((l) => (
              <TableRow key={l.userId}>
                <TableCell>
                  {l.userName || l.userId}
                  {l.unpriced && <Badge variant="outline" className="ml-2 border-amber-300 text-amber-800">no price</Badge>}
                </TableCell>
                {admin && <TableCell className="font-mono text-xs">{l.billingCode || "—"}</TableCell>}
                <TableCell className="text-right tabular-nums">{formatCents(l.gpuCents, st.currency)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCents(l.diskCents, st.currency)}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{formatCents(l.totalCents, st.currency)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={admin ? 4 : 3} className="font-medium">
                Total
              </TableCell>
              <TableCell className="text-right font-semibold tabular-nums">{formatCents(st.totalCents, st.currency)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      )}
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">
        Time zone: {st.timeZone}. Months end at midnight {st.timeZone}.
      </p>
    </Card>
  );
}
