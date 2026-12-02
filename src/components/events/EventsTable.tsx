import { Link } from "react-router";
import type { Event } from "@/api/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useNow } from "@/hooks/useNow";
import { formatRelative, formatTimestamp } from "@/lib/time";

/**
 * EventsTable lists hub events, newest first. `clusterNames` (ID → name) turns
 * cluster IDs into links; set `showCluster` on the global page. The endpoint
 * and IP columns appear only when some event has them (IPs: admins only, doc
 * 10 §14); `showEndpoint={false}` hides the endpoint column on an endpoint's page.
 */
export function EventsTable({
  events,
  showCluster = false,
  showEndpoint: allowEndpoint = true,
  clusterNames,
}: {
  events: Event[];
  showCluster?: boolean;
  showEndpoint?: boolean;
  clusterNames?: Map<string, string>;
}) {
  const now = useNow();
  const showIP = events.some((e) => e.ip);
  const showEndpoint = allowEndpoint && events.some((e) => e.endpointId);
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Time</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Message</TableHead>
          {showCluster && <TableHead>Cluster</TableHead>}
          {showEndpoint && <TableHead>Endpoint</TableHead>}
          <TableHead>Actor</TableHead>
          {showIP && <TableHead>IP</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {events.map((e) => (
          <TableRow key={e.id}>
            <TableCell className="text-muted-foreground" title={formatTimestamp(e.createdAt)}>
              {formatRelative(e.createdAt, now)}
            </TableCell>
            <TableCell>
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{e.type}</span>
            </TableCell>
            <TableCell className="max-w-md min-w-48 whitespace-normal">
              {e.message}
            </TableCell>
            {showCluster && (
              <TableCell>
                {e.clusterId ? <ClusterRef id={e.clusterId} name={clusterNames?.get(e.clusterId)} /> : <Dash />}
              </TableCell>
            )}
            {showEndpoint && (
              <TableCell>{e.endpointId ? <EndpointRef id={e.endpointId} /> : <Dash />}</TableCell>
            )}
            <TableCell className="font-mono text-xs">{e.actor || <Dash />}</TableCell>
            {showIP && <TableCell className="font-mono text-xs">{e.ip || <Dash />}</TableCell>}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function EndpointRef({ id }: { id: string }) {
  return (
    <Link to={`/admin/inference/${encodeURIComponent(id)}`} className="font-mono text-xs text-primary hover:underline">
      {id}
    </Link>
  );
}

// A deleted cluster has no name any more: show its ID without a link.
function ClusterRef({ id, name }: { id: string; name: string | undefined }) {
  if (!name) {
    return <span className="font-mono text-xs text-muted-foreground">{id}</span>;
  }
  return (
    <Link to={`/admin/clusters/${encodeURIComponent(id)}`} className="text-primary hover:underline">
      {name}
    </Link>
  );
}

function Dash() {
  return <span className="text-muted-foreground">-</span>;
}
