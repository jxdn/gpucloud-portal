import { Link } from "react-router";
import { Rocket } from "lucide-react";
import { InferenceList } from "@/components/inference/InferenceList";
import { Button } from "@/components/ui/button";
import { deployPath } from "@/lib/inference";

/** ClusterInferenceTab lists this cluster's endpoints, with Deploy prefilled with the cluster. */
export function ClusterInferenceTab({ clusterId, canDeploy }: { clusterId: string; canDeploy: boolean }) {
  return (
    <div className="grid gap-4">
      {canDeploy && (
        <div className="flex justify-end">
          <Button asChild>
            <Link to={deployPath(clusterId)}>
              <Rocket /> Deploy
            </Link>
          </Button>
        </div>
      )}
      <InferenceList clusterId={clusterId} canDeploy={canDeploy} />
    </div>
  );
}
