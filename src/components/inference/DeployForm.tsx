import { useState, type FormEvent, type ReactNode } from "react";
import { APIError } from "@/api/client";
import { errorMessage } from "@/api/errors";
import {
  ClusterConnected,
  CodeConflict,
  CodeNotFound,
  CodeValidation,
  MaxGPUs,
  MaxReplicas,
  MinReplicas,
  type Cluster,
  type CreateInferenceRequest,
  type Runtime,
} from "@/api/types";
import { Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  emptyDeployValues,
  hubFieldErrors,
  validateDeploy,
  type DeployField,
  type DeployValues,
  type FieldErrors,
} from "@/lib/deploy";
import { cn } from "@/lib/utils";

const advancedFields: DeployField[] = ["cpu", "memory", "extraArgs", "env"];

/**
 * serverErrors maps a failed create to form fields: the hub's validation
 * message per field (spec 09 §5.1), a name conflict to the name, an unknown
 * cluster to the cluster, anything else to the whole form.
 */
function serverErrors(err: unknown): FieldErrors {
  if (err instanceof APIError) {
    if (err.code === CodeValidation) {
      return hubFieldErrors(err.message);
    }
    if (err.code === CodeConflict) {
      return { name: err.message };
    }
    if (err.code === CodeNotFound) {
      return { clusterId: err.message };
    }
  }
  return { form: errorMessage(err) };
}

/**
 * DeployForm is the deploy inference form (spec 09 §11.2). It checks what
 * api.CreateInferenceRequest.Validate checks, then shows the hub's own
 * errors next to the fields they name.
 */
export function DeployForm({
  clusters,
  runtimes,
  initialClusterId,
  pending,
  onSubmit,
  onCancel,
}: {
  clusters: Cluster[];
  runtimes: Runtime[];
  initialClusterId: string;
  pending: boolean;
  /** onSubmit sends the request; it rejects with the hub's error. */
  onSubmit: (req: CreateInferenceRequest) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<DeployValues>(() => {
    const only = runtimes.length === 1 ? runtimes[0] : undefined;
    return {
      ...emptyDeployValues,
      clusterId: clusters.some((c) => c.id === initialClusterId) ? initialClusterId : "",
      runtime: only?.id ?? "",
      gpus: only ? String(only.defaultGpus) : "",
    };
  });
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<FieldErrors>({});
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const local = validateDeploy(values, runtimes);
  const shown: FieldErrors = { ...(submitted ? local.errors : {}), ...server };
  const runtime = runtimes.find((r) => r.id === values.runtime);
  const cluster = clusters.find((c) => c.id === values.clusterId);

  function set<K extends DeployField>(field: K, value: DeployValues[K]) {
    setValues((v) => ({ ...v, [field]: value }));
    setServer((s) => {
      if (!(field in s) && !("form" in s)) {
        return s;
      }
      const next = { ...s };
      delete next[field];
      delete next.form;
      return next;
    });
  }

  function chooseRuntime(rt: Runtime) {
    // The GPU field follows the runtime's default (spec 09 §8.1).
    setValues((v) => ({ ...v, runtime: rt.id, gpus: String(rt.defaultGpus) }));
    setServer((s) => {
      const next = { ...s };
      delete next.runtime;
      delete next.gpus;
      delete next.model;
      delete next.form;
      return next;
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    setServer({});
    if (!local.request) {
      if (advancedFields.some((f) => local.errors[f])) {
        setAdvancedOpen(true);
      }
      return;
    }
    try {
      await onSubmit(local.request);
    } catch (err) {
      const errs = serverErrors(err);
      setServer(errs);
      if (advancedFields.some((f) => errs[f])) {
        setAdvancedOpen(true);
      }
    }
  }

  const gpuWarning =
    runtime?.requiresGpu && cluster?.lastSeenAt && cluster.gpuAllocatable === 0
      ? "This cluster reports no allocatable GPUs, so the endpoint would stay unschedulable."
      : undefined;

  return (
    <form onSubmit={submit} noValidate className="grid max-w-3xl gap-6">
      <Field id="deploy-cluster" label="Cluster" error={shown.clusterId}>
        <NativeSelect
          id="deploy-cluster"
          value={values.clusterId}
          onChange={(e) => set("clusterId", e.target.value)}
          aria-invalid={shown.clusterId ? true : undefined}
        >
          <option value="">Choose a cluster…</option>
          {clusters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.status})
            </option>
          ))}
        </NativeSelect>
        {cluster && cluster.status !== ClusterConnected && !shown.clusterId && (
          <p className="text-xs text-amber-700">
            This cluster is {cluster.status}. The endpoint is saved now and deployed when its agent connects.
          </p>
        )}
      </Field>

      <Field
        id="deploy-name"
        label="Name"
        error={shown.name}
        help="Lowercase letters, digits and '-', up to 32 characters. Also the model name clients send."
      >
        <Input
          id="deploy-name"
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          placeholder="qwen-small"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={shown.name ? true : undefined}
        />
      </Field>

      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Runtime</legend>
        {runtimes.length === 0 ? (
          <p className="text-sm text-muted-foreground">The hub offers no runtimes.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {runtimes.map((rt) => (
              <RuntimeCard key={rt.id} runtime={rt} selected={rt.id === values.runtime} onSelect={() => chooseRuntime(rt)} />
            ))}
          </div>
        )}
        {shown.runtime && <ErrorText>{shown.runtime}</ErrorText>}
      </fieldset>

      <Field
        id="deploy-model"
        label="Model"
        error={shown.model}
        help={runtime ? <ModelHelp runtime={runtime} onUse={(m) => set("model", m)} /> : "Choose a runtime first."}
      >
        <Input
          id="deploy-model"
          value={values.model}
          onChange={(e) => set("model", e.target.value)}
          placeholder={runtime?.modelHint}
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
          aria-invalid={shown.model ? true : undefined}
        />
      </Field>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field
          id="deploy-gpus"
          label="GPUs"
          error={shown.gpus}
          help={gpuWarning ?? `0 to ${MaxGPUs} per replica${runtime ? `, default ${runtime.defaultGpus}` : ""}.`}
          helpTone={gpuWarning ? "warning" : undefined}
        >
          <Input
            id="deploy-gpus"
            type="number"
            inputMode="numeric"
            min={0}
            max={MaxGPUs}
            value={values.gpus}
            onChange={(e) => set("gpus", e.target.value)}
            aria-invalid={shown.gpus ? true : undefined}
          />
        </Field>
        <Field id="deploy-replicas" label="Replicas" error={shown.replicas} help={`${MinReplicas} to ${MaxReplicas}.`}>
          <Input
            id="deploy-replicas"
            type="number"
            inputMode="numeric"
            min={MinReplicas}
            max={MaxReplicas}
            value={values.replicas}
            onChange={(e) => set("replicas", e.target.value)}
            aria-invalid={shown.replicas ? true : undefined}
          />
        </Field>
      </div>

      <details
        open={advancedOpen}
        onToggle={(e) => setAdvancedOpen(e.currentTarget.open)}
        className="rounded-md border bg-card px-4 py-3"
      >
        <summary className="cursor-pointer text-sm font-medium select-none">Advanced</summary>
        <div className="mt-4 grid gap-6">
          <div className="grid gap-6 sm:grid-cols-2">
            <Field
              id="deploy-cpu"
              label="CPU request"
              error={shown.cpu}
              help={`Kubernetes quantity. Empty uses the runtime default${runtime ? ` (${runtime.defaultCpu})` : ""}.`}
            >
              <Input
                id="deploy-cpu"
                value={values.cpu}
                onChange={(e) => set("cpu", e.target.value)}
                placeholder={runtime?.defaultCpu}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={shown.cpu ? true : undefined}
              />
            </Field>
            <Field
              id="deploy-memory"
              label="Memory request"
              error={shown.memory}
              help={`Kubernetes quantity. Empty uses the runtime default${runtime ? ` (${runtime.defaultMemory})` : ""}.`}
            >
              <Input
                id="deploy-memory"
                value={values.memory}
                onChange={(e) => set("memory", e.target.value)}
                placeholder={runtime?.defaultMemory}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={shown.memory ? true : undefined}
              />
            </Field>
          </div>
          <Field
            id="deploy-args"
            label="Extra arguments"
            error={shown.extraArgs}
            help="One per line, added after the runtime's own arguments."
          >
            <Textarea
              id="deploy-args"
              value={values.extraArgs}
              onChange={(e) => set("extraArgs", e.target.value)}
              placeholder={"--max-model-len=4096"}
              rows={3}
              spellCheck={false}
              className="font-mono"
              aria-invalid={shown.extraArgs ? true : undefined}
            />
          </Field>
          <Field
            id="deploy-env"
            label="Environment variables"
            error={shown.env}
            help="One KEY=value per line. Lines starting with # are ignored. Don't put secrets here: they are stored and shown in plain text."
          >
            <Textarea
              id="deploy-env"
              value={values.env}
              onChange={(e) => set("env", e.target.value)}
              placeholder={"LOG_LEVEL=info"}
              rows={3}
              spellCheck={false}
              className="font-mono"
              aria-invalid={shown.env ? true : undefined}
            />
          </Field>
        </div>
      </details>

      {shown.form && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {shown.form}
        </p>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />} Deploy
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function RuntimeCard({ runtime, selected, onSelect }: { runtime: Runtime; selected: boolean; onSelect: () => void }) {
  return (
    <label
      className={cn(
        "flex cursor-pointer flex-col gap-1 rounded-lg border bg-card p-3 text-sm shadow-xs transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
        selected ? "border-primary ring-1 ring-primary" : "hover:bg-accent/50",
      )}
    >
      <span className="flex items-center gap-2">
        <input
          type="radio"
          name="runtime"
          value={runtime.id}
          checked={selected}
          onChange={onSelect}
          className="size-4 accent-primary"
        />
        <span className="font-medium">{runtime.displayName || runtime.id}</span>
        {runtime.requiresGpu && (
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase">GPU</span>
        )}
      </span>
      {runtime.description && <span className="text-xs text-muted-foreground">{runtime.description}</span>}
      <span className="mt-1 truncate font-mono text-[11px] text-muted-foreground" title={runtime.image}>
        {runtime.image}
      </span>
    </label>
  );
}

function ModelHelp({ runtime, onUse }: { runtime: Runtime; onUse: (model: string) => void }) {
  if (!runtime.modelHint) {
    return null;
  }
  return (
    <span>
      Example: <code className="font-mono break-all">{runtime.modelHint}</code>{" "}
      <button type="button" className="text-primary hover:underline" onClick={() => onUse(runtime.modelHint)}>
        Use this
      </button>
    </span>
  );
}

function Field({
  id,
  label,
  error,
  help,
  helpTone,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  help?: ReactNode;
  helpTone?: "warning";
  children: ReactNode;
}) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <ErrorText>{error}</ErrorText>}
      {help && <p className={cn("text-xs", helpTone === "warning" ? "text-amber-700" : "text-muted-foreground")}>{help}</p>}
    </div>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return <p className="text-sm text-red-700">{children}</p>;
}
