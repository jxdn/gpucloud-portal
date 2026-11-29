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
import { can } from "@/lib/roles";

export function InferencePage() {
  const me = useMe();
  // A user calls endpoints but sees no clusters (doc 10 §2): no cluster
  // filter, and no calls to the infrastructure routes.
  const infra = can(me.data?.role, "viewInfrastructure");
  const clusters = useClusters(infra);
  const [params, setParams] = useSearchParams();
  const clusterId = infra ? (params.get("clusterId") ?? "") : "";
  // Deploying is for operators and admins (doc 10 §2); the hub enforces it too.
  const canDeploy = can(me.data?.role, "deployInference");

  function selectCluster(id: string) {
    setParams(id ? { clusterId: id } : {}, { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Inference"
        description={
          infra
            ? "LLM inference endpoints with OpenAI-compatible URLs."
            : "Models you can call, with OpenAI-compatible URLs. Open one to try it and get code samples."
        }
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
      {infra && (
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
      )}
      <InferenceList clusterId={clusterId} canDeploy={canDeploy} showRuntimes={infra} />
    </>
  );
}
