import { lazy, Suspense } from "react";
import { Loading } from "@/components/Spinner";

// xterm.js is loaded only when the Terminal tab opens, in its own chunk.
const ClusterTerminal = lazy(() => import("./ClusterTerminal"));

/**
 * ClusterTerminalTab is the admin-only web shell for a cluster (spec 09 §10,
 * doc 10 §9.4). `canConnect` is false while the agent is disconnected: an
 * open session keeps running, but a new one can't start.
 */
export function ClusterTerminalTab({ clusterId, canConnect }: { clusterId: string; canConnect: boolean }) {
  return (
    <Suspense fallback={<Loading label="Loading the terminal…" />}>
      <ClusterTerminal clusterId={clusterId} canConnect={canConnect} />
    </Suspense>
  );
}
