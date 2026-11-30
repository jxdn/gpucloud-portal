import { lazy, Suspense } from "react";
import { Loading } from "@/components/Spinner";
import { shellPath } from "@/lib/shell";

// xterm.js is loaded only when the Terminal tab opens, in its own chunk.
const Terminal = lazy(() => import("@/components/terminal/Terminal"));

const notConnected = {
  title: "The agent is not connected",
  detail: "The terminal opens once the cluster is Connected.",
};

/**
 * ClusterTerminalTab is the admin-only web shell for a cluster (spec 09 §10,
 * doc 10 §9.4). `canConnect` is false while the agent is disconnected: an
 * open session keeps running, but a new one can't start.
 */
export function ClusterTerminalTab({ clusterId, canConnect }: { clusterId: string; canConnect: boolean }) {
  return (
    <Suspense fallback={<Loading label="Loading the terminal…" />}>
      <Terminal
        path={shellPath(clusterId)}
        target="cluster"
        canConnect={canConnect}
        idleInfo={notConnected}
        label="Cluster terminal"
        footer={
          <>
            A restricted shell on the hub with only <span className="font-mono">kubectl</span>, acting as you with
            cluster-admin rights. Every session is recorded in the events.
          </>
        }
      />
    </Suspense>
  );
}
