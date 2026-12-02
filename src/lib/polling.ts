import { ClusterConnected, PhaseFailed, PhaseReady, type ClusterStatus, type EndpointPhase } from "../api/types.ts";

// Polling intervals from spec 09 §11.2.

/** Lists (clusters, events) refresh every 5 s. */
export const listRefetchMs = 5_000;

/** Detail pages refresh every 2 s while something is changing... */
export const fastRefetchMs = 2_000;

/** ...and every 10 s once it has settled. */
export const slowRefetchMs = 10_000;

/**
 * clusterRefetchMs is the cluster detail interval: a Connected cluster has
 * settled (10 s); Pending and Disconnected ones are waiting for the agent, so
 * the page polls every 2 s to show the flip to Connected quickly.
 */
export function clusterRefetchMs(status: ClusterStatus | undefined): number {
  return status === ClusterConnected ? slowRefetchMs : fastRefetchMs;
}

/**
 * waitForConnectedMs is the Add cluster dialog's interval: every 2 s until
 * the new cluster is Connected, then stop (false).
 */
export function waitForConnectedMs(status: ClusterStatus | undefined): number | false {
  return status === ClusterConnected ? false : fastRefetchMs;
}

/**
 * endpointRefetchMs is the endpoint detail interval: every 2 s while the
 * phase is changing, every 10 s once it is Ready or Failed.
 */
export function endpointRefetchMs(phase: EndpointPhase | undefined): number {
  return phase === PhaseReady || phase === PhaseFailed ? slowRefetchMs : fastRefetchMs;
}

/**
 * clusterViewRefetchMs is the cluster view's interval (resources, pods):
 * each refresh lists every node and pod on the cluster, so not faster than 15 s.
 */
export const clusterViewRefetchMs = 15_000;
