import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ArrowLeft, Plus, X } from "lucide-react";
import { APIError } from "@/api/client";
import { errorMessage } from "@/api/errors";
import { useBillingPrices } from "@/api/billingQueries";
import { useCreatePod, usePodOffers, usePodTemplates } from "@/api/podQueries";
import { CodeConflict, CodeValidation, PriceKindDisk, type GPUOffer, type PodTemplate } from "@/api/types";
import { CodeBlock } from "@/components/CodeBlock";
import { ErrorAlert } from "@/components/ErrorAlert";
import { PageHeader } from "@/components/PageHeader";
import { Loading, Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  buildPodRequest,
  formatBytes,
  formatVCPU,
  initialPodForm,
  maxGpusChoice,
  offerTitle,
  podCreateCommand,
  podFieldErrors,
  templateDisabledReason,
  type PodFieldErrors,
  type PodFormValues,
} from "@/lib/pods";
import { currentPrice, diskChargeNote } from "@/lib/billing";
import { pathModeChoices, usesKeep } from "@/lib/podLinks";
import { formatMicros, hourlyEstimateMicros } from "@/lib/money";
import { cn } from "@/lib/utils";

/** CreatePodPage is /offers/create?cluster=&product= (spec 13 §6). */
export function CreatePodPage() {
  const [params] = useSearchParams();
  const clusterId = params.get("cluster") ?? "";
  const product = params.get("product") ?? "";
  const offers = usePodOffers(clusterId ? { cluster: clusterId } : {});
  const templates = usePodTemplates();
  const offer = offers.data?.find((o) => o.clusterId === clusterId && o.gpuProduct === product);

  const back = (
    <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
      <Link to="/offers">
        <ArrowLeft /> Offers
      </Link>
    </Button>
  );
  if (offers.isPending || templates.isPending) {
    return <>{back}<Loading label="Loading the offer…" /></>;
  }
  if (offers.isError || templates.isError) {
    return <>{back}<ErrorAlert title="Could not load the offer" error={offers.error ?? templates.error} /></>;
  }
  if (!offer) {
    return (
      <>
        {back}
        <PageHeader title="Create a pod" />
        <p className="text-sm text-muted-foreground">
          This offer is gone (the GPUs were taken or the cluster changed). <Link className="underline" to="/offers">Pick another offer</Link>.
        </p>
      </>
    );
  }
  return (
    <>
      {back}
      <PageHeader title="Create a pod" description={`${offerTitle(offer)} on ${offer.clusterName || offer.clusterId}`} />
      <CreatePodForm offer={offer} templates={(templates.data ?? []).filter((t) => !t.hidden)} />
    </>
  );
}

function serverErrors(err: unknown): PodFieldErrors {
  if (err instanceof APIError) {
    if (err.code === CodeValidation) {
      return podFieldErrors(err.message);
    }
    if (err.code === CodeConflict) {
      return { name: err.message };
    }
  }
  return { form: errorMessage(err) };
}

function CreatePodForm({ offer, templates }: { offer: GPUOffer; templates: PodTemplate[] }) {
  const navigate = useNavigate();
  const create = useCreatePod();
  const firstOK = templates.find((t) => !templateDisabledReason(t, offer));
  const [v, setV] = useState<PodFormValues>(() => initialPodForm(firstOK));
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<PodFieldErrors>({});
  const template = templates.find((t) => t.id === v.template);
  const { request, errors } = buildPodRequest(v, offer, template);
  const shown: PodFieldErrors = { ...(submitted ? errors : {}), ...server };
  const maxGpus = maxGpusChoice(offer);
  const prices = useBillingPrices();
  const diskPrice = currentPrice(prices.data, PriceKindDisk)?.priceMicros;
  const hourly = hourlyEstimateMicros(v.gpus || 0, offer.pricePerHourMicros, v.diskGiB || 0, diskPrice);

  function set<K extends keyof PodFormValues>(k: K, value: PodFormValues[K]) {
    setV((prev) => ({ ...prev, [k]: value }));
    setServer({});
  }

  function pickTemplate(t: PodTemplate) {
    // A new template brings its own default disk, ports and name.
    setV((prev) => ({ ...initialPodForm(t), gpus: prev.gpus, env: prev.env }));
    setServer({});
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length > 0) {
      return;
    }
    create.mutate(request, {
      onSuccess: (pod) => navigate(`/pods/${encodeURIComponent(pod.id)}`),
      onError: (err) => setServer(serverErrors(err)),
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]" noValidate>
      <div className="grid min-w-0 gap-6">
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Template</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {templates.map((t) => {
              const reason = templateDisabledReason(t, offer);
              const selected = t.id === v.template;
              return (
                <label
                  key={t.id}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-lg border p-3 text-sm",
                    selected && "border-primary ring-1 ring-primary",
                    reason && "cursor-not-allowed opacity-60",
                  )}
                >
                  <input
                    type="radio"
                    name="template"
                    className="mt-1"
                    checked={selected}
                    disabled={!!reason}
                    onChange={() => pickTemplate(t)}
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">{t.displayName || t.id}</span>
                    <span className="block text-muted-foreground">{t.description}</span>
                    {reason && <span className="mt-1 block text-xs text-amber-800">Unavailable: {reason}</span>}
                  </span>
                </label>
              );
            })}
          </div>
          <FieldError text={shown.template} />
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField id="pod-name" label="Name" error={shown.name}>
            <Input id="pod-name" value={v.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" spellCheck={false} aria-invalid={!!shown.name} />
          </FormField>
          <FormField id="pod-gpus" label={`GPUs (1–${maxGpus})`} error={shown.gpus}>
            <Input id="pod-gpus" type="number" min={1} max={maxGpus} value={v.gpus} onChange={(e) => set("gpus", Number(e.target.value))} aria-invalid={!!shown.gpus} />
          </FormField>
          <FormField id="pod-disk" label="Disk (GiB, /workspace)" error={shown.diskGiB}>
            <Input id="pod-disk" type="number" min={template?.minDiskGiB} max={offer.maxDiskGiB} value={v.diskGiB} onChange={(e) => set("diskGiB", Number(e.target.value))} aria-invalid={!!shown.diskGiB} />
          </FormField>
        </div>
        {offer.maxGpusPerPod === 0 && (
          <p className="-mt-3 text-xs text-muted-foreground">No free GPU right now; the pod will wait for one (Pending).</p>
        )}

        {template?.custom && (
          <FormField id="pod-image" label="Image" error={shown.image}>
            <Input id="pod-image" placeholder="ghcr.io/org/image:tag" value={v.image} onChange={(e) => set("image", e.target.value)} spellCheck={false} aria-invalid={!!shown.image} />
          </FormField>
        )}

        <Rows
          title="Environment variables"
          error={shown.env}
          rows={v.env}
          add={() => set("env", [...v.env, { key: "", value: "" }])}
          remove={(i) => set("env", v.env.filter((_, j) => j !== i))}
          render={(r, i) => (
            <>
              <Input aria-label="Name" placeholder="NAME" value={r.key} spellCheck={false} onChange={(e) => set("env", v.env.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} />
              <Input aria-label="Value" placeholder="value" value={r.value} spellCheck={false} onChange={(e) => set("env", v.env.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
            </>
          )}
        />
        <Rows
          title="Ports"
          error={shown.ports}
          rows={v.ports}
          cols="grid-cols-[6rem_minmax(0,1fr)_minmax(0,1.3fr)_auto]"
          hint="Path: how a browser link's /p/<pod>/<port>/ prefix reaches the app. Use Keep only if the app has a base-path setting."
          add={() => set("ports", [...v.ports, { port: "", name: "", pathMode: "" }])}
          remove={(i) => set("ports", v.ports.filter((_, j) => j !== i))}
          render={(r, i) => (
            <>
              <Input aria-label="Port" placeholder="8000" inputMode="numeric" value={r.port} onChange={(e) => set("ports", v.ports.map((x, j) => (j === i ? { ...x, port: e.target.value } : x)))} />
              <Input aria-label="Port name" placeholder="name (optional)" value={r.name} spellCheck={false} onChange={(e) => set("ports", v.ports.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <NativeSelect aria-label="Path" value={r.pathMode} onChange={(e) => set("ports", v.ports.map((x, j) => (j === i ? { ...x, pathMode: e.target.value } : x)))}>
                {pathModeChoices.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </NativeSelect>
            </>
          )}
        />

        <details className="rounded-lg border p-3" open={!!(shown.command || shown.args)}>
          <summary className="cursor-pointer text-sm font-medium">Advanced: command and args</summary>
          <p className="mt-2 text-xs text-muted-foreground">One item per line. Empty keeps the template's.</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <FormField id="pod-command" label="Command" error={shown.command}>
              <Textarea id="pod-command" rows={3} className="font-mono text-xs" value={v.command} onChange={(e) => set("command", e.target.value)} />
            </FormField>
            <FormField id="pod-args" label="Args" error={shown.args}>
              <Textarea id="pod-args" rows={3} className="font-mono text-xs" value={v.args} onChange={(e) => set("args", e.target.value)} />
            </FormField>
          </div>
        </details>

        {(shown.form || shown.clusterId || shown.gpuProduct) && (
          <p role="alert" className="text-sm text-red-700">
            {[shown.form, shown.clusterId, shown.gpuProduct].filter(Boolean).join("; ")}
          </p>
        )}
        <div>
          <p className="mb-1.5 text-sm font-medium">Same pod from the command line</p>
          <CodeBlock code={podCreateCommand(request, offer.clusterName || offer.clusterId)} label="hubctl command" />
          {usesKeep(request.ports) && (
            <p className="mt-1.5 text-xs text-muted-foreground">Path modes aren't settable from hubctl yet; this command strips the prefix.</p>
          )}
        </div>
      </div>

      <Card className="h-fit shadow-none lg:sticky lg:top-6">
        <CardHeader>
          <CardTitle className="text-base">Summary</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">GPUs</dt>
            <dd>{v.gpus || 0} × {offerTitle(offer)}</dd>
            <dt className="text-muted-foreground">CPU</dt>
            <dd>{formatVCPU(offer.cpuPerGpuMilli * (v.gpus || 0))}</dd>
            <dt className="text-muted-foreground">RAM</dt>
            <dd>{formatBytes(offer.memoryPerGpuBytes * (v.gpus || 0))}</dd>
            <dt className="text-muted-foreground">Disk</dt>
            <dd>{v.diskGiB || 0} GiB</dd>
            <dt className="text-muted-foreground">Cluster</dt>
            <dd>{offer.clusterName || offer.clusterId}</dd>
            <dt className="text-muted-foreground">Cost</dt>
            <dd>
              <span className="font-semibold">≈ {formatMicros(hourly.micros, prices.data?.currency)}/h</span>
              {!hourly.priced && <span className="block text-xs text-muted-foreground">Some prices aren't set; they count as 0.</span>}
            </dd>
          </dl>
          <p className="text-xs text-muted-foreground">{diskChargeNote}</p>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending && <Spinner />} Create pod
          </Button>
        </CardContent>
      </Card>
    </form>
  );
}

function FieldError({ text }: { text?: string }) {
  return text ? <p className="text-sm text-red-700">{text}</p> : null;
}

function FormField({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      <FieldError text={error} />
    </div>
  );
}

function Rows<T>({
  title,
  hint,
  cols = "grid-cols-[1fr_1fr_auto]",
  rows,
  error,
  add,
  remove,
  render,
}: {
  title: string;
  hint?: string;
  cols?: string;
  rows: T[];
  error?: string;
  add: () => void;
  remove: (i: number) => void;
  render: (row: T, i: number) => ReactNode;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">{title}</legend>
      {rows.map((r, i) => (
        <div key={i} className={cn("grid gap-2", cols)}>
          {render(r, i)}
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove row ${i + 1}`} onClick={() => remove(i)}>
            <X />
          </Button>
        </div>
      ))}
      <FieldError text={error} />
      {hint && rows.length > 0 && <p className="text-xs text-muted-foreground">{hint}</p>}
      <Button type="button" variant="outline" size="sm" className="w-fit" onClick={add}>
        <Plus /> Add
      </Button>
    </fieldset>
  );
}
