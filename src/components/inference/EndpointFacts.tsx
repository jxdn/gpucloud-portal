import type { ReactNode } from "react";
import { Link } from "react-router";
import type { InferenceEndpoint, Runtime } from "@/api/types";
import { CopyButton } from "@/components/CopyButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCan } from "@/hooks/useArea";
import { useNow } from "@/hooks/useNow";
import { isFullEndpoint, type AnyEndpoint } from "@/lib/inference";
import { formatRelative, formatTimestamp } from "@/lib/time";

/**
 * EndpointFacts shows the endpoint URL and, for the full endpoint, what was
 * deployed and where. A user gets the summary (doc 10 §2): URL, model, ID.
 */
export function EndpointFacts({ endpoint: e, runtime }: { endpoint: AnyEndpoint; runtime?: Runtime }) {
  return (
    <div className="grid gap-4">
      <Card className="gap-3">
        <CardHeader>
          <CardTitle className="text-sm">Endpoint URL</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2">
            <span className="min-w-0 flex-1 font-mono text-sm break-all">{e.url}</span>
            <CopyButton value={e.url} />
          </div>
          <p className="text-xs text-muted-foreground">
            OpenAI-compatible base URL. Send <code className="font-mono">model: "{e.name}"</code> in requests.
          </p>
        </CardContent>
      </Card>
      {isFullEndpoint(e) ? (
        <DeploymentFacts endpoint={e} runtime={runtime} />
      ) : (
        <Card className="gap-4">
          <CardHeader>
            <CardTitle className="text-sm">Details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
              <Fact label="Model">
                <span className="font-mono text-xs break-all">{e.model}</span>
              </Fact>
              <EndpointIDFact id={e.id} />
            </dl>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function EndpointIDFact({ id }: { id: string }) {
  return (
    <Fact label="Endpoint ID">
      <span className="inline-flex items-center gap-2">
        <span className="font-mono text-xs">{id}</span>
        <CopyButton value={id} className="h-6 px-2 text-xs" />
      </span>
    </Fact>
  );
}

function DeploymentFacts({ endpoint: e, runtime }: { endpoint: InferenceEndpoint; runtime?: Runtime }) {
  const now = useNow();
  // Clusters live in the Admin area (UX-1): a link only there.
  const infra = useCan()("viewInfrastructure");
  const env = Object.entries(e.env ?? {}).sort(([a], [b]) => a.localeCompare(b));
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="gap-4">
        <CardHeader>
          <CardTitle className="text-sm">Deployment</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
            <Fact label="Cluster">
              {infra ? (
                <Link to={`/admin/clusters/${encodeURIComponent(e.clusterId)}`} className="text-primary hover:underline">
                  {e.clusterName || e.clusterId}
                </Link>
              ) : (
                e.clusterName || e.clusterId
              )}
            </Fact>
            <Fact label="Runtime">{runtime?.displayName || e.runtime}</Fact>
            <Fact label="Model">
              <span className="font-mono text-xs break-all">{e.model}</span>
            </Fact>
            <Fact label="Replicas">
              <span className="tabular-nums">
                {e.readyReplicas} / {e.replicas} ready
              </span>
            </Fact>
            <Fact label="GPUs">{e.gpus === 0 ? "none" : `${e.gpus} per replica`}</Fact>
            <Fact label="CPU request">{e.cpu || <Default value={runtime?.defaultCpu} />}</Fact>
            <Fact label="Memory request">{e.memory || <Default value={runtime?.defaultMemory} />}</Fact>
          </dl>
        </CardContent>
      </Card>
      <Card className="gap-4">
        <CardHeader>
          <CardTitle className="text-sm">Details</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
            <EndpointIDFact id={e.id} />
            <Fact label="Created">{formatTimestamp(e.createdAt)}</Fact>
            <Fact label="Updated">
              <span title={formatTimestamp(e.updatedAt)}>{formatRelative(e.updatedAt, now)}</span>
            </Fact>
            <Fact label="Extra arguments">
              {e.extraArgs && e.extraArgs.length > 0 ? (
                <ul className="font-mono text-xs">
                  {e.extraArgs.map((a, i) => (
                    <li key={i} className="break-all">
                      {a}
                    </li>
                  ))}
                </ul>
              ) : (
                <Dash />
              )}
            </Fact>
            <Fact label="Environment">
              {env.length > 0 ? (
                <ul className="font-mono text-xs">
                  {env.map(([k, v]) => (
                    <li key={k} className="break-all">
                      {k}={v}
                    </li>
                  ))}
                </ul>
              ) : (
                <Dash />
              )}
            </Fact>
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

function Default({ value }: { value: string | undefined }) {
  return <span className="text-muted-foreground">runtime default{value ? ` (${value})` : ""}</span>;
}

function Dash() {
  return <span className="text-muted-foreground">-</span>;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  );
}
