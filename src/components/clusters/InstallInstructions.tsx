import type { ReactNode } from "react";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { ClusterConnected, type Cluster, type CreateClusterResponse } from "@/api/types";
import { CodeBlock } from "@/components/CodeBlock";
import { Spinner } from "@/components/Spinner";
import { StatusPill } from "@/components/StatusPill";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { CATrustSteps } from "./CATrustSteps";

/**
 * InstallInstructions shows the one-time install command for a new cluster
 * and the agent's connection state while the dialog waits for it.
 */
export function InstallInstructions({
  created,
  current,
}: {
  created: CreateClusterResponse;
  current: Cluster | undefined;
}) {
  const status = current?.status ?? created.cluster.status;
  const connected = status === ClusterConnected;
  return (
    <div className="grid gap-5">
      <Alert variant="warning">
        <TriangleAlert />
        <AlertTitle>Copy the install command now</AlertTitle>
        <AlertDescription>
          It contains this cluster's agent token, which is shown only once. If you lose it, delete the cluster and add
          it again.
        </AlertDescription>
      </Alert>

      {created.caRequired && <Step n={1} title="Trust the hub's CA"><CATrustSteps /></Step>}

      <Step n={created.caRequired ? 2 : 1} title="Install the agent">
        <p className="text-sm">Run this where kubectl points at the cluster you are adding:</p>
        <CodeBlock code={created.installCommand} label="Install command" />
      </Step>

      {connected ? (
        <Alert variant="success">
          <CheckCircle2 />
          <AlertTitle>Agent connected</AlertTitle>
          <AlertDescription>
            {current?.kubernetesVersion
              ? `Kubernetes ${current.kubernetesVersion}, ${current.nodeCount} node(s), ${current.gpuAllocatable} GPU(s).`
              : "The cluster is ready."}
          </AlertDescription>
        </Alert>
      ) : (
        <div role="status" className="flex items-center gap-3 rounded-md border bg-muted/40 px-3 py-2.5 text-sm">
          <Spinner className="text-muted-foreground" />
          <span className="flex-1">Waiting for the agent to connect…</span>
          <StatusPill status={status} />
        </div>
      )}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <span className="flex size-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
          {n}
        </span>
        {title}
      </h3>
      <div className="grid gap-2 pl-7">{children}</div>
    </section>
  );
}
