import { Link, useNavigate, useSearchParams } from "react-router";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { useClusters, useCreateInference, useRuntimes } from "@/api/queries";
import type { CreateInferenceRequest } from "@/api/types";
import { ErrorAlert } from "@/components/ErrorAlert";
import { DeployForm } from "@/components/inference/DeployForm";
import { PageHeader } from "@/components/PageHeader";
import { Loading } from "@/components/Spinner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useAreaPath, useCan } from "@/hooks/useArea";
import { useMe } from "@/hooks/useMe";

/** DeployInferencePage is /inference/new?clusterId= (spec 09 §11.2), operator+ (doc 10 §2). */
export function DeployInferencePage() {
  const [params] = useSearchParams();
  const clusterId = params.get("clusterId") ?? "";
  const navigate = useNavigate();
  const me = useMe();
  const ap = useAreaPath();
  const canDeploy = useCan()("deployInference");
  const clusters = useClusters(canDeploy);
  const runtimes = useRuntimes(canDeploy);
  const create = useCreateInference();
  const back = clusterId ? `/admin/clusters/${encodeURIComponent(clusterId)}?tab=inference` : ap("/inference");

  async function submit(req: CreateInferenceRequest) {
    const ep = await create.mutateAsync(req);
    navigate(ap(`/inference/${encodeURIComponent(ep.id)}`));
  }

  let body;
  if (me.isPending) {
    body = <Loading />;
  } else if (!canDeploy) {
    body = (
      <Alert variant="warning" className="max-w-3xl">
        <ShieldAlert />
        <AlertTitle>Deploying needs the operator or admin role</AlertTitle>
        <AlertDescription>Ask an admin if you need to deploy models. You can still use the endpoints that exist.</AlertDescription>
      </Alert>
    );
  } else if (clusters.isPending || runtimes.isPending) {
    body = <Loading />;
  } else if (!clusters.data || !runtimes.data) {
    body = <ErrorAlert error={clusters.error ?? runtimes.error} title="Could not load clusters and runtimes" />;
  } else if (clusters.data.length === 0) {
    body = (
      <Alert className="max-w-3xl">
        <AlertTitle>No clusters yet</AlertTitle>
        <AlertDescription>An admin needs to add a cluster before you can deploy a model.</AlertDescription>
      </Alert>
    );
  } else {
    body = (
      <DeployForm
        clusters={clusters.data}
        runtimes={runtimes.data}
        initialClusterId={clusterId}
        pending={create.isPending}
        onSubmit={submit}
        onCancel={() => navigate(back)}
      />
    );
  }

  return (
    <>
      <Link to={back} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {clusterId ? "Cluster" : "Inference"}
      </Link>
      <PageHeader title="Deploy a model" description="Run a model server on a cluster and get an OpenAI-compatible URL." />
      {body}
    </>
  );
}
