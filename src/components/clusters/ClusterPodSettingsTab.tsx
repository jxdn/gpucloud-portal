import { useState, type FormEvent, type ReactNode } from "react";
import { APIError } from "@/api/client";
import { errorMessage } from "@/api/errors";
import { useClusterPodSettings, useUpdateClusterPodSettings } from "@/api/podQueries";
import { CodeValidation, DefaultPodMaxDiskGiB, MaxEgressCIDRs, MaxPodDiskGiB, MinPodDiskGiB, type ClusterPodSettings } from "@/api/types";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Loading, Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fieldErrors, settingsFields, splitLines } from "@/lib/pods";

/** ClusterPodSettingsTab is the admin's GPU pod settings for one cluster (spec 13 §5.5). */
export function ClusterPodSettingsTab({ clusterId }: { clusterId: string }) {
  const settings = useClusterPodSettings(clusterId);
  if (settings.isPending) {
    return <Loading />;
  }
  if (settings.isError) {
    return <ErrorAlert title="Could not load the pod settings" error={settings.error} />;
  }
  return <SettingsForm clusterId={clusterId} initial={settings.data} />;
}

interface Values {
  storageClass: string;
  maxDiskGiB: string;
  runtimeClassName: string;
  egress: string;
  httpProxy: string;
  httpsProxy: string;
  noProxy: string;
}

function SettingsForm({ clusterId, initial }: { clusterId: string; initial: ClusterPodSettings }) {
  const save = useUpdateClusterPodSettings(clusterId);
  const [v, setV] = useState<Values>({
    storageClass: initial.storageClass ?? "",
    maxDiskGiB: String(initial.maxDiskGiB || DefaultPodMaxDiskGiB),
    runtimeClassName: initial.runtimeClassName ?? "",
    egress: (initial.podEgressAllowCidrs ?? []).join("\n"),
    httpProxy: initial.httpProxy ?? "",
    httpsProxy: initial.httpsProxy ?? "",
    noProxy: initial.noProxy ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  function set(k: keyof Values, value: string) {
    setV((p) => ({ ...p, [k]: value }));
    setSaved(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    const disk = Number(v.maxDiskGiB);
    if (!/^\d+$/.test(v.maxDiskGiB) || disk < MinPodDiskGiB || disk > MaxPodDiskGiB) {
      local.maxDiskGiB = `${MinPodDiskGiB} to ${MaxPodDiskGiB} GiB`;
    }
    const cidrs = splitLines(v.egress);
    if (cidrs.length > MaxEgressCIDRs) {
      local.podEgressAllowCidrs = `At most ${MaxEgressCIDRs} ranges`;
    }
    setErrors(local);
    if (Object.keys(local).length > 0) {
      return;
    }
    const body: ClusterPodSettings = { maxDiskGiB: disk };
    const opt = { storageClass: v.storageClass, runtimeClassName: v.runtimeClassName, httpProxy: v.httpProxy, httpsProxy: v.httpsProxy, noProxy: v.noProxy };
    for (const [k, val] of Object.entries(opt)) {
      if (val.trim()) {
        (body as unknown as Record<string, string>)[k] = val.trim();
      }
    }
    if (cidrs.length > 0) {
      body.podEgressAllowCidrs = cidrs;
    }
    save.mutate(body, {
      onSuccess: () => setSaved(true),
      onError: (err) =>
        setErrors(err instanceof APIError && err.code === CodeValidation ? fieldErrors(err.message, settingsFields) : { form: errorMessage(err) }),
    });
  }

  return (
    <Card className="shadow-none">
      <CardContent className="py-5">
        <form onSubmit={submit} className="grid max-w-2xl gap-5" noValidate>
          <p className="text-sm text-muted-foreground">
            How this cluster runs GPU pods. Changes apply to pods created or started from now on.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <F id="ps-sc" label="StorageClass" hint="Empty: the cluster's default class." error={errors.storageClass}>
              <Input id="ps-sc" value={v.storageClass} onChange={(e) => set("storageClass", e.target.value)} spellCheck={false} />
            </F>
            <F id="ps-disk" label="Max disk per pod (GiB)" error={errors.maxDiskGiB}>
              <Input id="ps-disk" type="number" min={MinPodDiskGiB} max={MaxPodDiskGiB} value={v.maxDiskGiB} onChange={(e) => set("maxDiskGiB", e.target.value)} />
            </F>
            <F id="ps-rc" label="RuntimeClass" hint='e.g. "nvidia"; empty for none.' error={errors.runtimeClassName}>
              <Input id="ps-rc" value={v.runtimeClassName} onChange={(e) => set("runtimeClassName", e.target.value)} spellCheck={false} />
            </F>
          </div>
          <F
            id="ps-egress"
            label="Allowed internal ranges (CIDR, one per line)"
            hint="Pods can't reach private networks (10/8, 172.16/12, 192.168/16, 100.64/10, 169.254/16) unless listed here, e.g. a campus proxy or mirror."
            error={errors.podEgressAllowCidrs}
          >
            <Textarea id="ps-egress" rows={3} className="font-mono text-xs" value={v.egress} onChange={(e) => set("egress", e.target.value)} placeholder="10.20.30.40/32" />
          </F>
          <div className="grid gap-4 sm:grid-cols-3">
            <F id="ps-http" label="HTTP proxy" error={errors.httpProxy}>
              <Input id="ps-http" value={v.httpProxy} onChange={(e) => set("httpProxy", e.target.value)} spellCheck={false} placeholder="http://proxy:3128" />
            </F>
            <F id="ps-https" label="HTTPS proxy" error={errors.httpsProxy}>
              <Input id="ps-https" value={v.httpsProxy} onChange={(e) => set("httpsProxy", e.target.value)} spellCheck={false} />
            </F>
            <F id="ps-no" label="No proxy" error={errors.noProxy}>
              <Input id="ps-no" value={v.noProxy} onChange={(e) => set("noProxy", e.target.value)} spellCheck={false} placeholder=".svc,.cluster.local" />
            </F>
          </div>
          {errors.form && (
            <p role="alert" className="text-sm text-red-700">
              {errors.form}
            </p>
          )}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Spinner />} Save
            </Button>
            {saved && <span className="text-sm text-emerald-700" role="status">Saved</span>}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function F({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
