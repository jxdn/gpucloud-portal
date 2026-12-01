import { useState, type FormEvent, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { APIError } from "@/api/client";
import { errorMessage } from "@/api/errors";
import { useCreateExternal } from "@/api/externalQueries";
import { MaxAPIKeyLen, MaxDisplayNameLen, MaxUpstreamURLLen } from "@/api/types";
import { Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildExternalRequest,
  emptyExternalForm,
  externalCreateErrors,
  externalFormErrors,
  noUpdateNote,
  upstreamHint,
  type ExternalForm,
} from "@/lib/external";
import { nameRule } from "@/lib/names";

/**
 * AddExternalDialog registers an external endpoint (admin, spec 12 §8.1).
 * The API key lives only in this form's state: it is a password input, never
 * shown, logged or stored, and the form is cleared whenever the dialog closes.
 */
export function AddExternalDialog() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ExternalForm>(emptyExternalForm);
  const [submitted, setSubmitted] = useState(false);
  const create = useCreateExternal();

  const local = submitted ? externalFormErrors(form) : {};
  const hub: Record<string, string> = create.error
    ? create.error instanceof APIError
      ? externalCreateErrors(create.error.status, create.error.message)
      : { form: errorMessage(create.error) }
    : {};
  const errors = { ...hub, ...local };

  function onOpenChange(next: boolean) {
    if (create.isPending) {
      return;
    }
    setOpen(next);
    // Clear everything, the key above all, on open and on close.
    setForm(emptyExternalForm);
    setSubmitted(false);
    create.reset();
  }

  function set<K extends keyof ExternalForm>(k: K, v: ExternalForm[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(externalFormErrors(form)).length > 0) {
      return;
    }
    create.mutate(buildExternalRequest(form), { onSuccess: () => onOpenChangeAfterSuccess() });
  }

  function onOpenChangeAfterSuccess() {
    setOpen(false);
    setForm(emptyExternalForm);
    setSubmitted(false);
    create.reset();
  }

  const hint = upstreamHint(form.upstreamURL);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> Add external endpoint
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add an external endpoint</DialogTitle>
          <DialogDescription>
            An OpenAI-compatible server outside the platform's clusters. Users call it through the hub with their hub token, metered by
            the LiteLLM add-on.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <Field id="ext-name" label="Name" error={errors.name} help={`${nameRule.replace(/^must be /, "")}.`}>
            <Input id="ext-name" value={form.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" spellCheck={false} aria-invalid={!!errors.name} autoFocus />
          </Field>
          <Field id="ext-display" label="Display name (optional)" error={errors.displayName}>
            <Input id="ext-display" value={form.displayName} onChange={(e) => set("displayName", e.target.value)} autoComplete="off" maxLength={MaxDisplayNameLen + 10} aria-invalid={!!errors.displayName} />
          </Field>
          <Field id="ext-upstream" label="Upstream URL" error={errors.upstreamURL} help={hint ?? "The base URL up to and including /v1, e.g. http://10.1.2.3:8000/v1."}>
            <Input id="ext-upstream" type="url" value={form.upstreamURL} onChange={(e) => set("upstreamURL", e.target.value)} placeholder="http://10.1.2.3:8000/v1" autoComplete="off" spellCheck={false} maxLength={MaxUpstreamURLLen + 10} aria-invalid={!!errors.upstreamURL} className="font-mono text-xs" />
          </Field>
          <Field id="ext-model" label="Model" error={errors.model} help="The upstream model ID, sent as is. Clients send this too.">
            <Input id="ext-model" value={form.model} onChange={(e) => set("model", e.target.value)} placeholder="meta-llama/Llama-3.1-8B-Instruct" autoComplete="off" spellCheck={false} aria-invalid={!!errors.model} className="font-mono text-xs" />
          </Field>
          <Field id="ext-key" label="API key (optional)" error={errors.apiKey} help="Sent upstream as a Bearer token. Stored by the hub and never shown again.">
            <Input id="ext-key" type="password" value={form.apiKey} onChange={(e) => set("apiKey", e.target.value)} autoComplete="off" spellCheck={false} maxLength={MaxAPIKeyLen + 10} aria-invalid={!!errors.apiKey} data-1p-ignore data-lpignore="true" />
          </Field>
          <p className="text-sm text-muted-foreground">{noUpdateNote}</p>
          {errors.form && (
            <p role="alert" className="text-sm text-red-700">
              {errors.form}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={create.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Spinner />} Add
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ id, label, error, help, children }: { id: string; label: string; error?: string; help?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : (
        help && <p className="text-xs text-muted-foreground">{help}</p>
      )}
    </div>
  );
}
