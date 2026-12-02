import { Link } from "react-router";
import type { Cluster } from "@/api/types";
import { StatusPill } from "@/components/StatusPill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useNow } from "@/hooks/useNow";
import { formatRelative, formatTimestamp } from "@/lib/time";

/**
 * ClustersTable lists clusters (spec 09 §11.2): name, status, versions, size,
 * endpoints, last seen. `endpointCounts` (cluster ID → endpoints, not counting
 * deleting ones) is undefined while the inference list loads.
 */
// Nodes and GPUs are 0 until the agent first reports, so show "-" until then.
export function ClustersTable({
  clusters,
  endpointCounts,
}: {
  clusters: Cluster[];
  endpointCounts?: Map<string, number>;
}) {
  const now = useNow();
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Name</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Kubernetes</TableHead>
          <TableHead className="text-right">Nodes</TableHead>
          <TableHead className="text-right">GPUs</TableHead>
          <TableHead className="text-right">Endpoints</TableHead>
          <TableHead>Agent</TableHead>
          <TableHead>Last seen</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {clusters.map((c) => (
          <TableRow key={c.id}>
            <TableCell>
              <Link to={`/admin/clusters/${encodeURIComponent(c.id)}`} className="font-medium text-primary hover:underline">
                {c.name}
              </Link>
              <div className="font-mono text-xs text-muted-foreground">{c.id}</div>
            </TableCell>
            <TableCell>
              <StatusPill status={c.status} />
            </TableCell>
            <TableCell className="font-mono text-xs">{c.kubernetesVersion || <Dash />}</TableCell>
            <TableCell className="text-right tabular-nums">{c.lastSeenAt ? c.nodeCount : <Dash />}</TableCell>
            <TableCell className="text-right tabular-nums">{c.lastSeenAt ? c.gpuAllocatable : <Dash />}</TableCell>
            <TableCell className="text-right tabular-nums">
              {endpointCounts ? (
                <Link
                  to={`/admin/clusters/${encodeURIComponent(c.id)}?tab=inference`}
                  className="text-primary hover:underline"
                  aria-label={`Endpoints on ${c.name}`}
                >
                  {endpointCounts.get(c.id) ?? 0}
                </Link>
              ) : (
                <Dash />
              )}
            </TableCell>
            <TableCell className="font-mono text-xs">{c.agentVersion || <Dash />}</TableCell>
            <TableCell className="text-muted-foreground" title={formatTimestamp(c.lastSeenAt)}>
              {formatRelative(c.lastSeenAt, now)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Dash() {
  return <span className="text-muted-foreground">-</span>;
}
