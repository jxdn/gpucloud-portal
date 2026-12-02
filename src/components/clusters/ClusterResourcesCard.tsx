import { Info } from "lucide-react";
import { useClusterResources } from "@/api/clusterViewQueries";
import type { ResourceTotals } from "@/api/types";
import { Loading } from "@/components/Spinner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { flatNode, formatCores, formatGiB, metricsNote, percent, viewError } from "@/lib/clusterView";
import { cn } from "@/lib/utils";

/**
 * ClusterResourcesCard shows a cluster's GPU, CPU and memory: requested
 * against allocatable, and live usage when metrics-server answers; then one
 * row per node (admin and operator, CV-2).
 */
export function ClusterResourcesCard({ clusterId, connected }: { clusterId: string; connected: boolean }) {
  const res = useClusterResources(clusterId, connected);
  const data = res.data;
  return (
    <Card className="gap-4">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-sm">Resources</CardTitle>
        {data && !data.metricsAvailable && (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title={data.metricsMessage}>
            <Info className="size-3.5" /> {metricsNote}
          </span>
        )}
      </CardHeader>
      <CardContent className="flex min-w-0 flex-col gap-4">
        {!connected && !data ? (
          <p className="text-sm text-muted-foreground">The agent is not connected. Resources show once it reconnects.</p>
        ) : res.isPending ? (
          <Loading />
        ) : (
          <>
            {res.isError && (
              <Alert variant={data ? "warning" : "destructive"}>
                <AlertDescription>{viewError(res.error).message}</AlertDescription>
              </Alert>
            )}
            {data && (
              <>
                <Totals t={data.totals} nodes={data.nodes.length} />
                <NodeTable nodes={data.nodes.map(flatNode)} />
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Totals({ t, nodes }: { t: ResourceTotals; nodes: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Meter
        label="GPUs"
        requested={t.gpuRequested}
        allocatable={t.gpuAllocatable}
        value={`${t.gpuRequested} / ${t.gpuAllocatable}`}
        hint={`capacity ${t.gpuCapacity} · ${nodes} node${nodes === 1 ? "" : "s"} · ${t.podCount} pods`}
      />
      <Meter
        label="CPU cores"
        requested={t.cpuRequestedMilli}
        allocatable={t.cpuAllocatableMilli}
        usage={t.cpuUsageMilli}
        value={`${formatCores(t.cpuRequestedMilli)} / ${formatCores(t.cpuAllocatableMilli)}`}
        usageText={t.cpuUsageMilli !== undefined ? `${formatCores(t.cpuUsageMilli)} used` : undefined}
        hint={`capacity ${formatCores(t.cpuCapacityMilli)}`}
      />
      <Meter
        label="Memory (GiB)"
        requested={t.memoryRequestedBytes}
        allocatable={t.memoryAllocatableBytes}
        usage={t.memoryUsageBytes}
        value={`${formatGiB(t.memoryRequestedBytes)} / ${formatGiB(t.memoryAllocatableBytes)}`}
        usageText={t.memoryUsageBytes !== undefined ? `${formatGiB(t.memoryUsageBytes)} used` : undefined}
        hint={`capacity ${formatGiB(t.memoryCapacityBytes)}`}
      />
    </div>
  );
}

function Meter(props: {
  label: string;
  requested: number;
  allocatable: number;
  usage?: number;
  value: string;
  usageText?: string;
  hint: string;
}) {
  const req = percent(props.requested, props.allocatable);
  const use = props.usage !== undefined ? percent(props.usage, props.allocatable) : undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="text-xs text-muted-foreground">{props.label}</div>
      <div className="text-xl font-semibold tabular-nums">
        {props.value}
        <span className="ml-1 text-xs font-normal text-muted-foreground">requested{req !== undefined && ` · ${req}%`}</span>
      </div>
      <Bar pct={req} className="bg-primary" label={`${props.label} requested`} />
      {props.usageText && (
        <>
          <Bar pct={use} className="bg-emerald-600" label={`${props.label} used`} />
          <div className="text-xs text-muted-foreground tabular-nums">
            {props.usageText}
            {use !== undefined && ` · ${use}%`}
          </div>
        </>
      )}
      <div className="text-xs text-muted-foreground tabular-nums">{props.hint}</div>
    </div>
  );
}

function Bar({ pct, className, label }: { pct: number | undefined; className: string; label: string }) {
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct ?? 0}
    >
      <div className={cn("h-full rounded-full", className)} style={{ width: `${Math.min(pct ?? 0, 100)}%` }} />
    </div>
  );
}

function NodeTable({ nodes }: { nodes: ReturnType<typeof flatNode>[] }) {
  if (nodes.length === 0) {
    return <p className="text-sm text-muted-foreground">No nodes.</p>;
  }
  return (
    <div className="min-w-0 overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Node</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>GPU</TableHead>
            <TableHead className="text-right">GPUs</TableHead>
            <TableHead className="text-right">CPU cores</TableHead>
            <TableHead className="text-right">Memory (GiB)</TableHead>
            <TableHead className="text-right">Pods</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {nodes.map((n) => (
            <TableRow key={n.name}>
              <TableCell className="max-w-56 truncate font-mono text-xs" title={n.name}>
                {n.name}
              </TableCell>
              <TableCell className="text-xs">
                <span className={n.ready ? "text-emerald-700" : "text-red-700"}>{n.ready ? "Ready" : "NotReady"}</span>
                {n.unschedulable && <span className="text-amber-700">, cordoned</span>}
              </TableCell>
              <TableCell className="max-w-48 truncate text-xs" title={n.gpuProduct}>
                {n.gpuProduct || <span className="text-muted-foreground">-</span>}
              </TableCell>
              <Amount requested={String(n.gpuRequested)} allocatable={String(n.gpuAllocatable)} />
              <Amount
                requested={formatCores(n.cpuRequestedMilli)}
                allocatable={formatCores(n.cpuAllocatableMilli)}
                used={n.cpuUsageMilli !== undefined ? formatCores(n.cpuUsageMilli) : undefined}
              />
              <Amount
                requested={formatGiB(n.memoryRequestedBytes)}
                allocatable={formatGiB(n.memoryAllocatableBytes)}
                used={n.memoryUsageBytes !== undefined ? formatGiB(n.memoryUsageBytes) : undefined}
              />
              <TableCell className="text-right tabular-nums">{n.podCount}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Amount({ requested, allocatable, used }: { requested: string; allocatable: string; used?: string }) {
  return (
    <TableCell className="text-right text-xs tabular-nums">
      <div title="requested / allocatable">
        {requested} / {allocatable}
      </div>
      {used !== undefined && <div className="text-muted-foreground">{used} used</div>}
    </TableCell>
  );
}
