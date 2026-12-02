import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { isNotFound } from "@/api/errors";
import { useCluster } from "@/api/queries";
import { ClusterConnected } from "@/api/types";
import { ClusterFacts } from "@/components/clusters/ClusterFacts";
import { ClusterResourcesCard } from "@/components/clusters/ClusterResourcesCard";
import { ClusterPodSettingsTab } from "@/components/clusters/ClusterPodSettingsTab";
import { ClusterInferenceTab } from "@/components/clusters/ClusterInferenceTab";
import { ClusterTerminalTab } from "@/components/clusters/ClusterTerminalTab";
import { ClusterWorkloadsTab } from "@/components/clusters/ClusterWorkloadsTab";
import { DeleteClusterDialog } from "@/components/clusters/DeleteClusterDialog";
import { ErrorAlert } from "@/components/ErrorAlert";
import { EventsCard } from "@/components/events/EventsCard";
import { PageHeader } from "@/components/PageHeader";
import { Loading } from "@/components/Spinner";
import { StatusPill } from "@/components/StatusPill";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { gpuPodsEnabled } from "@/flags";
import { useMe } from "@/hooks/useMe";
import { can } from "@/lib/roles";

const tabs = ["overview", "inference", "workloads", "terminal", "pods"] as const;
type Tab = (typeof tabs)[number];

function parseTab(v: string | null): Tab {
  return tabs.find((t) => t === v) ?? "overview";
}

export function ClusterDetailPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const me = useMe();
  const cluster = useCluster(id);
  const role = me.data?.role;
  // Once opened, the terminal stays mounted (hidden) when switching tabs, so
  // its session survives a look at the Overview.
  const [terminalOpened, setTerminalOpened] = useState(() => parseTab(params.get("tab")) === "terminal");

  if (cluster.isPending) {
    return <Loading />;
  }
  // A 404 wins over stale data: the cluster was deleted elsewhere.
  if (!cluster.data || isNotFound(cluster.error)) {
    return <ClusterError id={id} error={cluster.error} />;
  }

  const c = cluster.data;
  const connected = c.status === ClusterConnected;
  // Doc 10 §13: Terminal is admin-only, and needs a connected agent (spec 09 §11.2).
  const showTerminal = can(role, "webTerminal");
  let tab = parseTab(params.get("tab"));
  // A session that is already open stays visible if the agent drops.
  if (tab === "terminal" && (!showTerminal || (!connected && !terminalOpened))) {
    tab = "overview";
  }
  // GPU pod settings (spec 13 §5.5): admins, while the GPU pods flag is on.
  const showPodSettings = gpuPodsEnabled && can(role, "podSettings");
  if (tab === "pods" && !showPodSettings) {
    tab = "overview";
  }
  // The cluster view (CV-2): resources on Overview and the Pods tab, admin and operator.
  const showClusterView = can(role, "clusterView");
  if (tab === "workloads" && !showClusterView) {
    tab = "overview";
  }

  function selectTab(v: string) {
    if (v === "terminal") {
      setTerminalOpened(true);
    }
    setParams(v === "overview" ? {} : { tab: v }, { replace: true });
  }

  return (
    <>
      <BackLink />
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {c.name}
            <StatusPill status={c.status} />
          </span>
        }
        description={
          <span className="font-mono text-xs">
            {c.id}
            {c.kubernetesVersion && ` · Kubernetes ${c.kubernetesVersion}`}
          </span>
        }
        actions={can(role, "manageClusters") && <DeleteClusterDialog cluster={c} />}
      />
      {cluster.isError && (
        <div className="mb-4">
          <ErrorAlert error={cluster.error} title="Could not refresh this cluster" />
        </div>
      )}
      <Tabs value={tab} onValueChange={selectTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="inference">Inference</TabsTrigger>
          {showClusterView && (
            <TabsTrigger value="workloads" disabled={!connected && tab !== "workloads"} title={connected ? undefined : "The agent is not connected"}>
              Pods
            </TabsTrigger>
          )}
          {showTerminal && (
            <TabsTrigger value="terminal" disabled={!connected} title={connected ? undefined : "The agent is not connected"}>
              Terminal
            </TabsTrigger>
          )}
          {showPodSettings && <TabsTrigger value="pods">Pod settings</TabsTrigger>}
        </TabsList>
        <TabsContent value="overview" className="flex min-w-0 flex-col gap-6">
          <ClusterFacts cluster={c} />
          {showClusterView && <ClusterResourcesCard clusterId={c.id} connected={connected} />}
          <section className="flex min-w-0 flex-col gap-3">
            <h2 className="text-sm font-semibold">Events</h2>
            <EventsCard clusterId={c.id} />
          </section>
        </TabsContent>
        <TabsContent value="inference">
          <ClusterInferenceTab clusterId={c.id} canDeploy={can(role, "deployInference")} />
        </TabsContent>
        {showClusterView && tab === "workloads" && (
          <TabsContent value="workloads">
            <ClusterWorkloadsTab clusterId={c.id} />
          </TabsContent>
        )}
        {showTerminal && (terminalOpened || tab === "terminal") && (
          <TabsContent value="terminal" forceMount className="data-[state=inactive]:hidden">
            <ClusterTerminalTab clusterId={c.id} canConnect={connected} />
          </TabsContent>
        )}
        {showPodSettings && (
          <TabsContent value="pods">
            <ClusterPodSettingsTab clusterId={c.id} />
          </TabsContent>
        )}
      </Tabs>
    </>
  );
}

function BackLink() {
  return (
    <Link to="/admin/clusters" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" /> Clusters
    </Link>
  );
}

function ClusterError({ id, error }: { id: string; error: unknown }) {
  return (
    <>
      <BackLink />
      {isNotFound(error) ? (
        <Card className="items-center border-dashed py-12 text-center shadow-none">
          <div>
            <p className="font-medium">Cluster not found</p>
            <p className="mt-1 text-sm text-muted-foreground">
              No cluster with ID <span className="font-mono">{id}</span>. It may have been deleted.
            </p>
          </div>
        </Card>
      ) : (
        <ErrorAlert error={error} title="Could not load this cluster" />
      )}
    </>
  );
}
