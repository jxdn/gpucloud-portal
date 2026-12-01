import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { AlertCircle, ArrowLeft, Info, Loader2 } from "lucide-react";
import { isNotFound } from "@/api/errors";
import { useInference, useRuntimes } from "@/api/queries";
import { PhaseDeleting, PhaseFailed, PhasePending, PhaseReady } from "@/api/types";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EndpointUsage } from "@/components/usage/EndpointUsage";
import { useMe } from "@/hooks/useMe";
import { isFullEndpoint, type AnyEndpoint } from "@/lib/inference";
import { can } from "@/lib/roles";

const tabs = ["overview", "usage"] as const;
type Tab = (typeof tabs)[number];

function parseTab(v: string | null): Tab {
  return tabs.find((t) => t === v) ?? "overview";
}

/**
 * InferenceDetailPage is /inference/:id (spec 09 §11.2) with an Overview
 * and a Usage tab (spec 12 §5; ?tab=usage). The Overview stays mounted
 * while hidden, so a Try it conversation survives a look at the usage.
 * A user gets the endpoint summary (doc 10 §2): URL, model, phase, Try it
 * and code samples, without cluster, runtime, events or delete.
 */
export function InferenceDetailPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const me = useMe();
  const role = me.data?.role;
  const infra = can(role, "viewInfrastructure");
  const endpoint = useInference(id);
  const runtimes = useRuntimes(infra);

  if (endpoint.isPending) {
    return <Loading />;
  }
  // A 404 wins over stale data: the endpoint was deleted.
  if (!endpoint.data || isNotFound(endpoint.error)) {
    return <EndpointError id={id} error={endpoint.error} />;
  }

  const e = endpoint.data;
  const deleting = e.phase === PhaseDeleting;
  const full = isFullEndpoint(e);
  const canDelete = full && can(role, "deployInference") && !deleting;
  const tab = parseTab(params.get("tab"));

  function selectTab(v: string) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === "usage") {
          next.set("tab", v);
        } else {
          next.delete("tab");
        }
        return next;
      },
      { replace: true },
    );
  }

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
            {e.id}
            {full && (
              <>
                {" "}
                · on{" "}
                <Link to={`/clusters/${encodeURIComponent(e.clusterId)}`} className="text-primary hover:underline">
                  {e.clusterName || e.clusterId}
                </Link>
              </>
            )}
          </span>
        }
        actions={canDelete && <DeleteEndpointDialog endpoint={e} onDeleted={() => navigate("/inference")} />}
      />
      <div className="flex min-w-0 flex-col gap-6">
        {endpoint.isError && <ErrorAlert error={endpoint.error} title="Could not refresh this endpoint" />}
        <PhaseAlert endpoint={e} />
        <Tabs value={tab} onValueChange={selectTab}>
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="usage">Usage</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" forceMount className="flex min-w-0 flex-col gap-6 data-[state=inactive]:hidden">
            <EndpointFacts endpoint={e} runtime={full ? runtimes.data?.find((r) => r.id === e.runtime) : undefined} />
            {!deleting && (
              <div className="grid min-w-0 gap-4 xl:grid-cols-2">
                <TryIt endpoint={e} />
                <ApiExamples baseUrl={e.url} model={e.name} />
              </div>
            )}
            {infra && (
              <section className="flex min-w-0 flex-col gap-3">
                <h2 className="text-sm font-semibold">Events</h2>
                <EventsCard endpointId={e.id} />
              </section>
            )}
          </TabsContent>
          <TabsContent value="usage">
            <EndpointUsage endpointId={e.id} admin={can(role, "allUsage")} />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

/** PhaseAlert explains a phase that is not Ready, with the hub's message. */
function PhaseAlert({ endpoint: e }: { endpoint: AnyEndpoint }) {
  const message = isFullEndpoint(e) ? e.message : undefined;
  if (e.phase === PhaseReady) {
    return null;
  }
  if (e.phase === PhaseFailed) {
    return (
      <Alert variant="destructive">
        <AlertCircle />
        <AlertTitle>Deployment failed</AlertTitle>
        <AlertDescription>
          <p className="font-mono text-xs break-all">{message || "No details reported."}</p>
          <p>
            {isFullEndpoint(e)
              ? "Delete the endpoint and deploy it again with a fixed configuration."
              : "Ask an operator or admin to deploy it again."}
          </p>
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
        <p>{message || "The model server is not ready yet."}</p>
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
