import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Download, Eye, EyeOff, Pause, Play, TriangleAlert } from "lucide-react";
import { apiStream } from "@/api/client";
import { useBillingPrices } from "@/api/billingQueries";
import { usePodEvents } from "@/api/podQueries";
import { useSystemStatus } from "@/api/queries";
import type { Pod } from "@/api/types";
import { CodeBlock } from "@/components/CodeBlock";
import { CopyButton } from "@/components/CopyButton";
import { ErrorAlert } from "@/components/ErrorAlert";
import { OpenPodButtons, useLinksDisabled } from "@/components/pods/OpenPodButtons";
import { PodSSHBox } from "@/components/pods/PodSSHBox";
import { Loading } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  appendLog,
  connectCommands,
  emptyLog,
  formatGPUHours,
  jupyterURL,
  logText,
  maskValue,
  maxLogLines,
  podLogsPath,
  type LogBuffer,
} from "@/lib/pods";
import { formatMicros } from "@/lib/money";
import { linksHelpURL } from "@/lib/podLinks";
import { podExecPath } from "@/lib/shell";
import { formatTimestamp } from "@/lib/time";
import { cn } from "@/lib/utils";

const Terminal = lazy(() => import("@/components/terminal/Terminal"));

/** PodOverview is the Overview tab: facts, an orphaned banner and the Connect box. */
export function PodOverview({ pod, jupyter }: { pod: Pod; jupyter: boolean }) {
  const ports = pod.ports ?? [];
  const env = Object.entries(pod.env ?? {});
  const currency = useBillingPrices().data?.currency;
  const linksDisabled = useLinksDisabled();
  const podsStatus = useSystemStatus().data?.pods;
  const links = podsStatus?.linksEnabled === true && !linksDisabled;
  const linksURL = linksHelpURL(podsStatus?.linksBaseUrl);
  const facts: [string, React.ReactNode][] = [
    ["Image", <span className="font-mono text-xs break-all">{pod.image}</span>],
    ["Template", pod.template],
    ["GPUs", `${pod.gpus} × ${pod.model} (${pod.gpuProduct})`],
    ["CPU / memory", `${pod.cpu} / ${pod.memory}`],
    ["Disk", `${pod.diskGiB} GiB at /workspace`],
    ["Ports", ports.length ? ports.map((p) => `${p.name ? `${p.port} (${p.name})` : p.port}${p.pathMode === "keep" ? ", keeps the /p/ prefix" : ""}`).join("; ") : "—"],
    ["Env", env.length ? env.map(([k, v]) => `${k}=${maskValue(v)}`).join("  ") : "—"],
    ["Created", formatTimestamp(pod.createdAt)],
    ["Scheduled", pod.scheduledAt ? formatTimestamp(pod.scheduledAt) : "—"],
    ["Running since", pod.runningAt ? formatTimestamp(pod.runningAt) : "—"],
    ["GPU-hours", formatGPUHours(pod.gpuSeconds)],
    ["Cost so far", `${formatMicros(pod.costMicros, currency)} (GPU and disk)`],
    ["ID", <span className="font-mono text-xs">{pod.id}</span>],
  ];
  return (
    <div className="grid min-w-0 gap-6">
      {pod.orphaned && (
        <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          Orphaned: the owner {pod.ownerName ? `(${pod.ownerName}) ` : ""}is deleted or disabled. An admin can stop or
          destroy this pod.
        </p>
      )}
      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-base">Details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
              {facts.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="min-w-0 break-words">{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <div className="grid min-w-0 content-start gap-6">
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">Connect</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <p className="text-sm text-muted-foreground">
                With <span className="font-mono">hubctl</span> signed in to this hub:
              </p>
              {ports.length > 0 && links && (
                <div className="grid gap-1.5">
                  <OpenPodButtons pod={pod} />
                  <p className="text-xs text-muted-foreground">
                    {linksURL ? (
                      <>
                        Opens on <span className="font-mono">{linksURL}</span>.{" "}
                      </>
                    ) : null}
                    Apps must support a base path or use relative links (Jupyter, code-server and most dashboards do).
                  </p>
                </div>
              )}
              <CodeBlock code={connectCommands(pod.name, ports).join("\n")} label="hubctl commands" />
              {jupyter && pod.jupyterToken && <JupyterLink token={pod.jupyterToken} />}
            </CardContent>
          </Card>
          <PodSSHBox pod={pod} />
        </div>
      </div>
    </div>
  );
}

function JupyterLink({ token }: { token: string }) {
  const [shown, setShown] = useState(false);
  const url = jupyterURL(token);
  return (
    <div className="grid gap-1.5">
      <p className="text-sm">After port-forwarding 8888, open Jupyter Lab at:</p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-2 font-mono text-xs">
          {shown ? url : jupyterURL("•".repeat(12)).replace(/%E2%80%A2/g, "•")}
        </code>
        <Button variant="outline" size="icon" aria-label={shown ? "Hide token" : "Show token"} onClick={() => setShown(!shown)}>
          {shown ? <EyeOff /> : <Eye />}
        </Button>
        <CopyButton value={url} />
      </div>
    </div>
  );
}

/** PodTerminalTab opens a shell in the pod (spec 13 §5.5), only while it is Running. */
export function PodTerminalTab({ pod, running }: { pod: Pod; running: boolean }) {
  if (!running) {
    return <p className="py-10 text-center text-sm text-muted-foreground">Start the pod to open a terminal.</p>;
  }
  return (
    <Suspense fallback={<Loading label="Loading the terminal…" />}>
      <Terminal
        path={podExecPath(pod.id)}
        target="pod"
        canConnect={running}
        idleInfo={{ title: "The pod is not running", detail: "Start the pod to open a terminal." }}
        label="Pod terminal"
        footer={
          <>
            A shell in <span className="font-mono">{pod.name}</span>. Files outside /workspace are lost when the pod
            stops.
          </>
        }
      />
    </Suspense>
  );
}

/** PodLogs streams the container's logs (follow, last 500 lines), capped at 10 000 lines. */
export function PodLogs({ pod }: { pod: Pod }) {
  const [previous, setPrevious] = useState(false);
  // A new key starts a fresh stream (and an empty buffer) when the source changes.
  return <LogStream key={`${pod.id}/${previous}`} pod={pod} previous={previous} setPrevious={setPrevious} />;
}

function LogStream({ pod, previous, setPrevious }: { pod: Pod; previous: boolean; setPrevious: (v: boolean) => void }) {
  const [paused, setPaused] = useState(false);
  const [buf, setBuf] = useState<LogBuffer>(emptyLog);
  const [state, setState] = useState<{ kind: "loading" | "streaming" | "ended" } | { kind: "error"; error: unknown }>({ kind: "loading" });
  const box = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    (async () => {
      try {
        // The previous container's logs are complete; there is nothing to follow.
        const res = await apiStream(podLogsPath(pod.id, { follow: !previous, previous }), ctrl.signal);
        setState({ kind: "streaming" });
        const reader = res.body?.getReader();
        const dec = new TextDecoder();
        while (reader) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          const text = dec.decode(value, { stream: true });
          setBuf((b) => appendLog(b, text));
        }
        setState({ kind: "ended" });
      } catch (err) {
        if (!ctrl.signal.aborted) {
          setState({ kind: "error", error: err });
        }
      }
    })();
    return () => ctrl.abort();
  }, [pod.id, previous]);

  useEffect(() => {
    if (!paused && box.current) {
      box.current.scrollTop = box.current.scrollHeight;
    }
  }, [buf, paused]);

  function download() {
    const url = URL.createObjectURL(new Blob([logText(buf)], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${pod.name}${previous ? "-previous" : ""}.log`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => setPaused(!paused)} aria-pressed={paused}>
          {paused ? <Play /> : <Pause />} {paused ? "Resume scrolling" : "Pause scrolling"}
        </Button>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={previous} onChange={(e) => setPrevious(e.target.checked)} /> Previous container
        </label>
        <Button variant="outline" size="sm" onClick={download} disabled={buf.lines.length === 0 && !buf.partial}>
          <Download /> Download
        </Button>
        <span className="text-xs text-muted-foreground" role="status">
          {state.kind === "loading" ? "Connecting…" : state.kind === "streaming" ? (previous ? "Loading…" : "Following") : state.kind === "ended" ? "Stream ended" : ""}
          {buf.dropped > 0 && ` · showing the last ${maxLogLines.toLocaleString()} lines`}
        </span>
      </div>
      {state.kind === "error" && <ErrorAlert title="Could not load logs" error={state.error} />}
      <pre
        ref={box}
        aria-label="Pod logs"
        className="h-[min(65vh,600px)] min-h-72 overflow-auto rounded-lg border bg-[#0b1120] p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all text-slate-100"
      >
        {buf.lines.join("\n")}
        {buf.partial && (buf.lines.length ? "\n" : "") + buf.partial}
        {state.kind !== "loading" && buf.lines.length === 0 && !buf.partial && <span className="text-slate-400">No log lines yet.</span>}
      </pre>
    </div>
  );
}

/** PodEventsList merges the hub's and Kubernetes' events, newest first; admin access is highlighted. */
export function PodEventsList({ podId }: { podId: string }) {
  const events = usePodEvents(podId);
  if (events.isPending) {
    return <Loading label="Loading events…" />;
  }
  if (events.isError) {
    return <ErrorAlert title="Could not load events" error={events.error} />;
  }
  const { rows, kubernetesUnavailable } = events.data;
  return (
    <div className="grid gap-3">
      {kubernetesUnavailable && (
        <p className="text-sm text-muted-foreground">The cluster is not connected, so only the hub's events are shown.</p>
      )}
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No events yet.</p>
      ) : (
        <ol className="grid divide-y rounded-lg border">
          {rows.map((r) => (
            <li
              key={r.key}
              className={cn(
                "grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[11rem_12rem_minmax(0,1fr)]",
                r.adminAccess && "bg-amber-50",
                r.warning && "text-red-800",
              )}
            >
              <span className="text-xs text-muted-foreground tabular-nums">{formatTimestamp(r.time)}</span>
              <span className="font-mono text-xs">
                {r.type}
                <span className="ml-1 text-muted-foreground">{r.source === "kubernetes" ? "· k8s" : ""}</span>
              </span>
              <span className="min-w-0 break-words">
                {r.adminAccess && <span className="mr-1 font-medium text-amber-900">Admin access:</span>}
                {r.message}
                {r.actor && <span className="text-muted-foreground"> · {r.actor}</span>}
                {r.object && <span className="text-muted-foreground"> · {r.object}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
