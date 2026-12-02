import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { isNotFound } from "@/api/errors";
import { usePod, usePodTemplates } from "@/api/podQueries";
import { PodRunning } from "@/api/types";
import { ErrorAlert } from "@/components/ErrorAlert";
import { PageHeader } from "@/components/PageHeader";
import { OpenPodButtons } from "@/components/pods/OpenPodButtons";
import { PodActionButtons } from "@/components/pods/PodActionButtons";
import { PodPill } from "@/components/pods/PodPill";
import { PodEventsList, PodLogs, PodOverview, PodTerminalTab } from "@/components/pods/PodTabs";
import { Loading } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAreaPath } from "@/hooks/useArea";

const tabs = ["overview", "terminal", "logs", "events"] as const;
type Tab = (typeof tabs)[number];

function parseTab(v: string | null): Tab {
  return tabs.includes(v as Tab) ? (v as Tab) : "overview";
}

/** PodDetailPage is /pods/:id (spec 13 §6). Anyone but the owner or an admin gets the hub's 404. */
export function PodDetailPage() {
  const { id = "" } = useParams();
  const ap = useAreaPath();
  const pod = usePod(id);
  const templates = usePodTemplates();
  const [params, setParams] = useSearchParams();
  const tab = parseTab(params.get("tab"));
  // The terminal stays mounted once opened, so switching tabs keeps the session.
  const [terminalOpened, setTerminalOpened] = useState(tab === "terminal");

  const back = (
    <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
      <Link to={ap("/pods")}>
        <ArrowLeft /> Pods
      </Link>
    </Button>
  );
  if (pod.isPending) {
    return <>{back}<Loading label="Loading the pod…" /></>;
  }
  if (!pod.data) {
    return (
      <>
        {back}
        {isNotFound(pod.error) ? (
          <p className="text-sm text-muted-foreground">This pod doesn't exist, or it was destroyed.</p>
        ) : (
          <ErrorAlert title="Could not load the pod" error={pod.error} />
        )}
      </>
    );
  }
  const p = pod.data;
  const running = p.phase === PodRunning;
  const jupyter = !!templates.data?.find((t) => t.id === p.template)?.jupyter;

  function selectTab(v: string) {
    const t = parseTab(v);
    if (t === "terminal") {
      setTerminalOpened(true);
    }
    setParams(t === "overview" ? {} : { tab: t }, { replace: true });
  }

  return (
    <>
      {back}
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {p.name} <PodPill pod={p} />
          </span>
        }
        description={
          <>
            {p.gpus} × {p.model} · {p.clusterName || p.clusterId}
            {p.node && <> / {p.node}</>}
            {p.message && <span className="block">{p.message}</span>}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <OpenPodButtons pod={p} />
            <PodActionButtons pod={p} destroy />
          </div>
        }
      />
      {pod.isError && <ErrorAlert title="Could not refresh the pod" error={pod.error} />}
      <Tabs value={tab} onValueChange={selectTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="terminal">Terminal</TabsTrigger>
          <TabsTrigger value="logs">Logs</TabsTrigger>
          <TabsTrigger value="events">Events</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <PodOverview pod={p} jupyter={jupyter} />
        </TabsContent>
        {(terminalOpened || tab === "terminal") && (
          <TabsContent value="terminal" forceMount className="data-[state=inactive]:hidden">
            <PodTerminalTab pod={p} running={running} />
          </TabsContent>
        )}
        <TabsContent value="logs">
          <PodLogs pod={p} />
        </TabsContent>
        <TabsContent value="events">
          <PodEventsList podId={p.id} />
        </TabsContent>
      </Tabs>
    </>
  );
}
