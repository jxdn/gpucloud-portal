import { Rocket } from "lucide-react";
import { Placeholder } from "@/components/Placeholder";
import { Button } from "@/components/ui/button";

/** ClusterInferenceTab will list this cluster's endpoints with a Deploy button (T21). */
export function ClusterInferenceTab({ canDeploy }: { canDeploy: boolean }) {
  return (
    <div className="grid gap-4">
      {canDeploy && (
        <div className="flex justify-end">
          <Button disabled title="Arrives in T21">
            <Rocket /> Deploy
          </Button>
        </div>
      )}
      <Placeholder task="T21">Inference endpoints on this cluster: name, runtime, model, phase and URL.</Placeholder>
    </div>
  );
}
