import {
  ClusterConnected,
  ClusterDisconnected,
  ClusterPending,
  PhaseDeleting,
  PhaseDeploying,
  PhaseFailed,
  PhasePending,
  PhaseReady,
} from "../api/types.ts";

/** StatusTone is the colour of a status pill. */
export type StatusTone = "ok" | "progress" | "idle" | "error";

/**
 * statusTone maps a cluster status or endpoint phase to a pill colour:
 * green for Connected/Ready, amber for Pending/Deploying/Deleting,
 * grey for Disconnected (and anything unknown), red for Failed.
 */
export function statusTone(status: string): StatusTone {
  switch (status) {
    case ClusterConnected:
    case PhaseReady:
      return "ok";
    case ClusterPending:
    case PhasePending:
    case PhaseDeploying:
    case PhaseDeleting:
      return "progress";
    case PhaseFailed:
      return "error";
    case ClusterDisconnected:
    default:
      return "idle";
  }
}
