import { Link } from "react-router";
import { CopyButton } from "@/components/CopyButton";
import { StatusPill } from "@/components/StatusPill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { isFullEndpoint, type AnyEndpoint } from "@/lib/inference";
import { useAreaPath, useCan } from "@/hooks/useArea";

/**
 * InferenceTable lists endpoints (spec 09 §11.2): name, cluster, runtime,
 * model, phase and URL with a copy button. `showCluster` is off on a
 * cluster's own Inference tab. A user's summaries (doc 10 §2) have no
 * cluster or runtime, so those columns go.
 */
export function InferenceTable({
  endpoints,
  showCluster = true,
  runtimeNames,
}: {
  endpoints: AnyEndpoint[];
  showCluster?: boolean;
  runtimeNames?: Map<string, string>;
}) {
  const ap = useAreaPath();
  // On the user side even an admin sees no clusters (UX-1).
  const infra = useCan()("viewInfrastructure");
  const full = endpoints.every(isFullEndpoint);
  const showClusterCol = full && showCluster && infra;
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Name</TableHead>
          {showClusterCol && <TableHead>Cluster</TableHead>}
          {full && <TableHead>Runtime</TableHead>}
          <TableHead>Model</TableHead>
          <TableHead>Phase</TableHead>
          <TableHead>URL</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {endpoints.map((e) => (
          <TableRow key={e.id}>
            <TableCell>
              <Link to={ap(`/inference/${encodeURIComponent(e.id)}`)} className="font-medium text-primary hover:underline">
                {e.name}
              </Link>
              <div className="font-mono text-xs text-muted-foreground">{e.id}</div>
            </TableCell>
            {showClusterCol && isFullEndpoint(e) && (
              <TableCell>
                <Link to={`/admin/clusters/${encodeURIComponent(e.clusterId)}`} className="text-primary hover:underline">
                  {e.clusterName || e.clusterId}
                </Link>
              </TableCell>
            )}
            {full && isFullEndpoint(e) && <TableCell>{runtimeNames?.get(e.runtime) ?? e.runtime}</TableCell>}
            <TableCell className="max-w-64">
              <span className="block truncate font-mono text-xs" title={e.model}>
                {e.model}
              </span>
            </TableCell>
            <TableCell>
              <div className="flex flex-col items-start gap-1">
                <StatusPill status={e.phase} />
                {isFullEndpoint(e) && e.message && (
                  <span className="block max-w-56 truncate text-xs text-muted-foreground" title={e.message}>
                    {e.message}
                  </span>
                )}
              </div>
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-2">
                <span className="block max-w-72 truncate font-mono text-xs" title={e.url}>
                  {e.url}
                </span>
                <CopyButton value={e.url} className="h-6 px-2 text-xs" />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
