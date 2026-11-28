import { Link, useSearchParams } from "react-router";
import { Rocket } from "lucide-react";
import { useClusters } from "@/api/queries";
import { InferenceList } from "@/components/inference/InferenceList";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { useMe } from "@/hooks/useMe";
import { deployPath } from "@/lib/inference";
import { isOperatorOrAbove } from "@/lib/roles";

export function InferencePage() {
  const me = useMe();
  const clusters = useClusters();
  const [params, setParams] = useSearchParams();
  const clusterId = params.get("clusterId") ?? "";
  // Deploying is operator+ (doc 10 §2); the hub enforces it too.
  const canDeploy = isOperatorOrAbove(me.data?.role);

  function selectCluster(id: string) {
    setParams(id ? { clusterId: id } : {}, { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Inference"
        description="LLM inference endpoints with OpenAI-compatible URLs."
        actions={
          canDeploy && (
            <Button asChild>
              <Link to={deployPath(clusterId)}>
                <Rocket /> Deploy
              </Link>
            </Button>
          )
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Label htmlFor="cluster-filter" className="text-sm text-muted-foreground">
          Cluster
        </Label>
        <NativeSelect
          id="cluster-filter"
          className="w-56"
          value={clusterId}
          onChange={(e) => selectCluster(e.target.value)}
        >
          <option value="">All clusters</option>
          {(clusters.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          {clusterId && clusters.data && !clusters.data.some((c) => c.id === clusterId) && (
            <option value={clusterId}>{clusterId}</option>
          )}
        </NativeSelect>
      </div>
      <InferenceList clusterId={clusterId} canDeploy={canDeploy} />
    </>
  );
}
