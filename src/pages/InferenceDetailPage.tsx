import { Link, useNavigate, useParams } from "react-router";
import { AlertCircle, ArrowLeft, Info, Loader2 } from "lucide-react";
import { isNotFound } from "@/api/errors";
import { useInference, useRuntimes } from "@/api/queries";
import { PhaseDeleting, PhaseFailed, PhasePending, PhaseReady, type InferenceEndpoint } from "@/api/types";
import { ErrorAlert } from "@/components/ErrorAlert";
import { EventsCard } from "@/components/events/EventsCard";
import { ApiExamples } from "@/components/inference/ApiExamples";
import { DeleteEndpointDialog } from "@/components/inference/DeleteEndpointDialog";
import { EndpointFacts } from "@/components/inference/EndpointFacts";
import { TryIt } from "@/components/inference/TryIt";
import { PageHeader } from "@/components/PageHeader";
import { Loading } from "@/components/Spinner";
import { StatusPill } from "@/components/StatusPill";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { useMe } from "@/hooks/useMe";
import { isOperatorOrAbove } from "@/lib/roles";

/** InferenceDetailPage is /inference/:id (spec 09 §11.2). */
export function InferenceDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const me = useMe();
  const endpoint = useInference(id);
  const runtimes = useRuntimes();

  if (endpoint.isPending) {
    return <Loading />;
  }
  // A 404 wins over stale data: the endpoint was deleted.
  if (!endpoint.data || isNotFound(endpoint.error)) {
    return <EndpointError id={id} error={endpoint.error} />;
  }

  const e = endpoint.data;
  const deleting = e.phase === PhaseDeleting;
  const canDelete = isOperatorOrAbove(me.data?.role) && !deleting;

  return (
    <>
      <BackLink />
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {e.name}
            <StatusPill status={e.phase} />
          </span>
        }
        description={
          <span className="font-mono text-xs">
            {e.id} · on{" "}
            <Link to={`/clusters/${encodeURIComponent(e.clusterId)}`} className="text-primary hover:underline">
              {e.clusterName || e.clusterId}
            </Link>
          </span>
        }
        actions={canDelete && <DeleteEndpointDialog endpoint={e} onDeleted={() => navigate("/inference")} />}
      />
      <div className="flex min-w-0 flex-col gap-6">
        {endpoint.isError && <ErrorAlert error={endpoint.error} title="Could not refresh this endpoint" />}
        <PhaseAlert endpoint={e} />
        <EndpointFacts endpoint={e} runtime={runtimes.data?.find((r) => r.id === e.runtime)} />
        {!deleting && (
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">
            <TryIt endpoint={e} />
            <ApiExamples endpoint={e} />
          </div>
        )}
        <section className="flex min-w-0 flex-col gap-3">
          <h2 className="text-sm font-semibold">Events</h2>
          <EventsCard endpointId={e.id} />
        </section>
      </div>
    </>
  );
}

/** PhaseAlert explains a phase that is not Ready, with the hub's message. */
function PhaseAlert({ endpoint: e }: { endpoint: InferenceEndpoint }) {
  if (e.phase === PhaseReady) {
    return null;
  }
  if (e.phase === PhaseFailed) {
    return (
      <Alert variant="destructive">
        <AlertCircle />
        <AlertTitle>Deployment failed</AlertTitle>
        <AlertDescription>
          <p className="font-mono text-xs break-all">{e.message || "No details reported."}</p>
          <p>Delete the endpoint and deploy it again with a fixed configuration.</p>
        </AlertDescription>
      </Alert>
    );
  }
  if (e.phase === PhaseDeleting) {
    return (
      <Alert variant="warning">
        <Loader2 className="animate-spin" />
        <AlertTitle>Being deleted</AlertTitle>
        <AlertDescription>
          The agent is removing the model server. This page goes away once it is gone.
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <Alert>
      <Info />
      <AlertTitle>{e.phase === PhasePending ? "Waiting for the cluster" : "Starting"}</AlertTitle>
      <AlertDescription>
        <p>{e.message || "The model server is not ready yet."}</p>
        <p className="text-xs text-muted-foreground">
          Downloading a model can take several minutes. This page refreshes every 2 seconds.
        </p>
      </AlertDescription>
    </Alert>
  );
}

function BackLink() {
  return (
    <Link to="/inference" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" /> Inference
    </Link>
  );
}

function EndpointError({ id, error }: { id: string; error: unknown }) {
  return (
    <>
      <BackLink />
      {isNotFound(error) ? (
        <Card className="items-center border-dashed py-12 text-center shadow-none">
          <div>
            <p className="font-medium">Endpoint not found</p>
            <p className="mt-1 text-sm text-muted-foreground">
              No inference endpoint with ID <span className="font-mono">{id}</span>. It may have been deleted.
            </p>
          </div>
        </Card>
      ) : (
        <ErrorAlert error={error} title="Could not load this endpoint" />
      )}
    </>
  );
}
