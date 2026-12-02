import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Boxes, Search } from "lucide-react";
import { useClusterWorkloads } from "@/api/clusterViewQueries";
import { MaxClusterPods, type ClusterPod } from "@/api/types";
import { Loading } from "@/components/Spinner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { gpuPodsEnabled } from "@/flags";
import { useNow } from "@/hooks/useNow";
import {
  filterPods,
  formatAge,
  formatCores,
  formatGiB,
  namespaceOptions,
  podStatus,
  statusTone,
  viewError,
  type StatusTone,
} from "@/lib/clusterView";
import { formatTimestamp } from "@/lib/time";
import { cn } from "@/lib/utils";

const toneClass: Record<StatusTone, string> = {
  ok: "text-emerald-700",
  warn: "text-amber-700",
  bad: "text-red-700",
  muted: "text-muted-foreground",
};

/**
 * ClusterWorkloadsTab lists the pods running on a cluster, like
 * `kubectl get pods`, in every namespace or the one in ?ns= (CV-2).
 */
export function ClusterWorkloadsTab({ clusterId }: { clusterId: string }) {
  const [params, setParams] = useSearchParams();
  const ns = params.get("ns") ?? "";
  const [text, setText] = useState("");
  const list = useClusterWorkloads(clusterId, ns, true);
  const data = list.data;
  const err = list.isError ? viewError(list.error, ns) : undefined;

  function selectNamespace(v: string) {
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (v) {
          next.set("ns", v);
        } else {
          next.delete("ns");
        }
        return next;
      },
      { replace: true },
    );
  }

  const pods = data ? filterPods(data.pods, text) : [];
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect className="w-56" aria-label="Namespace" value={ns} onChange={(e) => selectNamespace(e.target.value)}>
          <option value="">All namespaces</option>
          {namespaceOptions(data?.namespaces, ns).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </NativeSelect>
        <div className="relative w-56">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" placeholder="Filter by name" aria-label="Filter pods by name" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        {data && (
          <span className="text-xs text-muted-foreground">
            {pods.length === data.pods.length ? `${data.pods.length} pods` : `${pods.length} of ${data.pods.length} pods`}
          </span>
        )}
      </div>
      {err && (
        <Alert variant={data && !list.isPlaceholderData ? "warning" : "destructive"}>
          <AlertDescription className="flex flex-wrap items-center gap-2">
            {err.message}
            {err.suggestNamespace && (
              <Button size="sm" variant="outline" className="h-7" onClick={() => selectNamespace(err.suggestNamespace ?? "")}>
                Show {err.suggestNamespace}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}
      {list.isPending ? (
        <Loading />
      ) : !data || (list.isError && list.isPlaceholderData) ? null : (
        <>
          {data.truncated && (
            <Alert variant="warning">
              <AlertDescription>Only the first {MaxClusterPods} pods are shown. Pick a namespace to see the rest.</AlertDescription>
            </Alert>
          )}
          {pods.length === 0 ? (
            <Card className="items-center border-dashed py-12 text-center shadow-none">
              <Boxes className="size-8 text-muted-foreground" />
              <p className="font-medium">{data.pods.length === 0 ? "No pods" : "No pods match"}</p>
            </Card>
          ) : (
            <Card className={cn("py-0", list.isPlaceholderData && "opacity-60")}>
              <PodTable pods={pods} />
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function PodTable({ pods }: { pods: ClusterPod[] }) {
  const now = useNow();
  return (
    <div className="min-w-0 overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Namespace</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Ready</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Restarts</TableHead>
            <TableHead>Node</TableHead>
            <TableHead className="text-right">Age</TableHead>
            <TableHead className="text-right">CPU</TableHead>
            <TableHead className="text-right">Memory</TableHead>
            <TableHead className="text-right">GPU</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pods.map((p) => (
            <TableRow key={`${p.namespace}/${p.name}`}>
              <TableCell className="max-w-36 truncate font-mono text-xs" title={p.namespace}>
                {p.namespace}
              </TableCell>
              <TableCell className="max-w-72">
                <div className="truncate font-mono text-xs" title={p.name}>
                  {p.name}
                </div>
                <HubLink pod={p} />
              </TableCell>
              <TableCell className="font-mono text-xs">{p.ready}</TableCell>
              <TableCell className={cn("text-xs whitespace-nowrap", toneClass[statusTone(p)])}>{podStatus(p)}</TableCell>
              <TableCell className="text-right text-xs tabular-nums">{p.restarts}</TableCell>
              <TableCell className="max-w-40 truncate font-mono text-xs" title={p.node}>
                {p.node || <span className="text-muted-foreground">-</span>}
              </TableCell>
              <TableCell className="text-right text-xs tabular-nums" title={formatTimestamp(p.createdAt)}>
                {formatAge(p.createdAt, now)}
              </TableCell>
              <TableCell className="text-right text-xs tabular-nums">{p.cpuRequestMilli ? formatCores(p.cpuRequestMilli) : "-"}</TableCell>
              <TableCell className="text-right text-xs whitespace-nowrap tabular-nums">
                {p.memoryRequestBytes ? `${formatGiB(p.memoryRequestBytes)} GiB` : "-"}
              </TableCell>
              <TableCell className="text-right text-xs tabular-nums">{p.gpuRequest || "-"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** HubLink points a hub-managed pod at its GPU pod or inference endpoint page. */
function HubLink({ pod }: { pod: ClusterPod }) {
  if (pod.hubEndpointId) {
    return (
      <Link className="text-xs text-primary hover:underline" to={`/admin/inference/${encodeURIComponent(pod.hubEndpointId)}`}>
        Inference endpoint
      </Link>
    );
  }
  if (pod.hubPodId && gpuPodsEnabled) {
    return (
      <Link className="text-xs text-primary hover:underline" to={`/admin/pods/${encodeURIComponent(pod.hubPodId)}`}>
        GPU pod
      </Link>
    );
  }
  return null;
}
