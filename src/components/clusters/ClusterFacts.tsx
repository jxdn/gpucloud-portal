import type { ReactNode } from "react";
import type { Cluster } from "@/api/types";
import { CopyButton } from "@/components/CopyButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useNow } from "@/hooks/useNow";
import { formatRelative, formatTimestamp } from "@/lib/time";

/** ClusterFacts shows what the agent last reported, as two cards: capacity and agent. */
export function ClusterFacts({ cluster }: { cluster: Cluster }) {
  const now = useNow();
  const reported = cluster.lastSeenAt !== undefined;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="gap-4">
        <CardHeader>
          <CardTitle className="text-sm">Capacity</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Nodes" value={reported ? cluster.nodeCount : "-"} />
            <Stat label="GPUs allocatable" value={reported ? cluster.gpuAllocatable : "-"} hint="nvidia.com/gpu" />
          </div>
          {!reported && <p className="mt-3 text-xs text-muted-foreground">The agent has not reported yet.</p>}
        </CardContent>
      </Card>
      <Card className="gap-4">
        <CardHeader>
          <CardTitle className="text-sm">Agent</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
            <Fact label="Cluster ID">
              <span className="inline-flex items-center gap-2">
                <span className="font-mono text-xs">{cluster.id}</span>
                <CopyButton value={cluster.id} className="h-6 px-2 text-xs" />
              </span>
            </Fact>
            <Fact label="Kubernetes">{mono(cluster.kubernetesVersion)}</Fact>
            <Fact label="Agent version">{mono(cluster.agentVersion)}</Fact>
            <Fact label="Last seen">
              <span title={formatTimestamp(cluster.lastSeenAt)}>{formatRelative(cluster.lastSeenAt, now)}</span>
            </Fact>
            <Fact label="Created">{formatTimestamp(cluster.createdAt)}</Fact>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

function mono(v: string | undefined) {
  return v ? <span className="font-mono text-xs">{v}</span> : <span className="text-muted-foreground">-</span>;
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="font-mono text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  );
}
