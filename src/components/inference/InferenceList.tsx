import { Link } from "react-router";
import { Boxes, Rocket } from "lucide-react";
import { useInferenceList, useRuntimes } from "@/api/queries";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Loading } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { deployPath } from "@/lib/inference";
import { InferenceTable } from "./InferenceTable";
import { useAreaPath } from "@/hooks/useArea";

/**
 * InferenceList loads and shows endpoints: all of them, or one cluster's
 * (the cluster's Inference tab).
 */
export function InferenceList({
  clusterId = "",
  canDeploy,
  showRuntimes = true,
}: {
  clusterId?: string;
  canDeploy: boolean;
  /** Load runtime names; off for a user, who may not list runtimes (doc 10 §2). */
  showRuntimes?: boolean;
}) {
  const ap = useAreaPath();
  const list = useInferenceList(clusterId);
  const runtimes = useRuntimes(showRuntimes);
  const runtimeNames = new Map((runtimes.data ?? []).map((r) => [r.id, r.displayName || r.id]));

  if (list.isPending) {
    return <Loading />;
  }
  if (!list.data) {
    return <ErrorAlert error={list.error} title="Could not load inference endpoints" />;
  }
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {list.isError && <ErrorAlert error={list.error} title="Could not refresh inference endpoints" />}
      {list.data.length === 0 ? (
        <Card className="items-center border-dashed py-12 text-center shadow-none">
          <Boxes className="size-8 text-muted-foreground" />
          <div>
            <p className="font-medium">No inference endpoints{clusterId ? " on this cluster" : ""}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {canDeploy
                ? "Deploy a model to get an OpenAI-compatible URL."
                : "An operator or admin deploys models. They will show up here."}
            </p>
          </div>
          {canDeploy && (
            <Button asChild>
              <Link to={ap(deployPath(clusterId))}>
                <Rocket /> Deploy
              </Link>
            </Button>
          )}
        </Card>
      ) : (
        <Card className="py-0">
          <InferenceTable endpoints={list.data} showCluster={!clusterId} runtimeNames={runtimeNames} />
        </Card>
      )}
    </div>
  );
}
