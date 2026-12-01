import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Cpu, HardDrive, Plus, Server } from "lucide-react";
import { useBillingPrices } from "@/api/billingQueries";
import { usePodOffers } from "@/api/podQueries";
import { PriceKindGPU, type BillingPricesResponse, type GPUOffer } from "@/api/types";
import { ErrorAlert } from "@/components/ErrorAlert";
import { PageHeader } from "@/components/PageHeader";
import { Loading } from "@/components/Spinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { useMe } from "@/hooks/useMe";
import {
  cudaChoices,
  formatBytes,
  formatGiB,
  formatVCPU,
  gibToMiB,
  gpuCountChoices,
  isFiltered,
  mibToGiB,
  offerKey,
  offerModels,
  offerQueryToParams,
  offerSorts,
  offerTitle,
  parseOfferQuery,
  type OfferQuery,
} from "@/lib/pods";
import { upcomingPrice } from "@/lib/billing";
import { formatMicros } from "@/lib/money";
import { can } from "@/lib/roles";
import { formatTimestamp } from "@/lib/time";
import { cn } from "@/lib/utils";

/**
 * OffersPage is /offers (spec 13 §6): free GPUs by model across clusters,
 * every 10 s. The filters live in the URL (same names and units as the API).
 * Everyone sees offers; only roles with ownPods get Create.
 */
export function OffersPage() {
  const me = useMe();
  const canCreate = can(me.data?.role, "ownPods");
  const [params, setParams] = useSearchParams();
  const q = parseOfferQuery(params);
  const offers = usePodOffers(q);
  const prices = useBillingPrices();

  // A user can't list clusters (no viewInfrastructure), so the cluster
  // filter offers the clusters seen in results so far.
  const [seen, setSeen] = useState<ReadonlyMap<string, string>>(new Map());
  const fresh = (offers.data ?? []).filter((o) => seen.get(o.clusterId) !== o.clusterName);
  if (fresh.length > 0) {
    setSeen(new Map([...seen, ...fresh.map((o): [string, string] => [o.clusterId, o.clusterName])]));
  }
  const clusters = [...seen].sort((a, b) => a[1].localeCompare(b[1]));

  function update(patch: Partial<OfferQuery>) {
    setParams(offerQueryToParams({ ...q, ...patch }), { replace: true });
  }

  const num = (v: string) => (v === "" ? undefined : Math.max(1, Math.floor(Number(v))) || undefined);

  return (
    <>
      <PageHeader
        title="Offers"
        description="Free GPUs by model across clusters. Pick one to start a pod from a template."
      />
      <Card className="mb-6 shadow-none">
        <CardContent className="grid gap-4 py-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="GPU model">
            {[undefined, ...offerModels].map((m) => (
              <Button
                key={m ?? "all"}
                size="sm"
                variant={q.model === m ? "default" : "outline"}
                aria-pressed={q.model === m}
                onClick={() => update({ model: m })}
              >
                {m ?? "All"}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Field label="GPUs" id="f-gpus">
              <NativeSelect id="f-gpus" value={q.gpus ?? ""} onChange={(e) => update({ gpus: num(e.target.value) })}>
                <option value="">Any</option>
                {gpuCountChoices.map((n) => (
                  <option key={n} value={n}>
                    {n}+ on one node
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Min GPU memory (GiB)" id="f-vram">
              <Input
                id="f-vram"
                type="number"
                min={1}
                inputMode="numeric"
                placeholder="Any"
                value={q.vramMin ? mibToGiB(q.vramMin) : ""}
                onChange={(e) => {
                  const g = num(e.target.value);
                  update({ vramMin: g ? gibToMiB(g) : undefined });
                }}
              />
            </Field>
            <Field label="Min CUDA" id="f-cuda">
              <NativeSelect id="f-cuda" value={q.cudaMin ?? ""} onChange={(e) => update({ cudaMin: e.target.value || undefined })}>
                <option value="">Any</option>
                {cudaChoices.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Min disk (GiB)" id="f-disk">
              <Input
                id="f-disk"
                type="number"
                min={1}
                inputMode="numeric"
                placeholder="Any"
                value={q.diskMin ?? ""}
                onChange={(e) => update({ diskMin: num(e.target.value) })}
              />
            </Field>
            <Field label="Cluster" id="f-cluster">
              <NativeSelect id="f-cluster" value={q.cluster ?? ""} onChange={(e) => update({ cluster: e.target.value || undefined })}>
                <option value="">All clusters</option>
                {clusters.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name || id}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Sort" id="f-sort">
              <NativeSelect id="f-sort" value={q.sort ?? "free"} onChange={(e) => update({ sort: e.target.value === "free" ? undefined : (e.target.value as OfferQuery["sort"]) })}>
                {offerSorts.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
        </CardContent>
      </Card>

      {offers.isError && <ErrorAlert title="Could not load offers" error={offers.error} />}
      {offers.isPending ? (
        <Loading label="Loading offers…" />
      ) : offers.data && offers.data.length === 0 ? (
        <Card className="border-dashed shadow-none">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            <p>No GPUs match these filters.</p>
            {isFiltered(q) && (
              <Button variant="link" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                Clear filters
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className={cn("grid gap-4 md:grid-cols-2 xl:grid-cols-3", offers.isPlaceholderData && "opacity-60")}>
          {offers.data?.map((o) => <OfferCard key={offerKey(o)} offer={o} canCreate={canCreate} prices={prices.data} />)}
        </div>
      )}
    </>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function OfferCard({ offer: o, canCreate, prices }: { offer: GPUOffer; canCreate: boolean; prices?: BillingPricesResponse }) {
  const currency = prices?.currency ?? "USD";
  const next = upcomingPrice(prices, PriceKindGPU, o.model);
  const unavailable = !!o.unavailableReason;
  const createTo = `/offers/create?${new URLSearchParams({ cluster: o.clusterId, product: o.gpuProduct })}`;
  return (
    <Card className={cn("shadow-none", unavailable && "bg-muted/40 opacity-70")}>
      <CardContent className="grid gap-3 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold">{offerTitle(o)}</h2>
            <p className="text-xs text-muted-foreground">
              <Server className="mr-1 inline size-3" aria-hidden />
              {o.clusterName || o.clusterId} · {o.nodes} {o.nodes === 1 ? "node" : "nodes"}
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-semibold tabular-nums">
              {o.gpuFree}
              <span className="text-base font-normal text-muted-foreground"> / {o.gpuTotal} free</span>
            </p>
            <p className="text-xs text-muted-foreground">up to {o.maxGpusPerPod} per pod</p>
          </div>
        </div>
        <p className="text-sm">
          {o.pricePerHourMicros !== undefined ? (
            <>
              <span className="font-semibold">{formatMicros(o.pricePerHourMicros, currency)}</span>
              <span className="text-muted-foreground"> / GPU-hour</span>
            </>
          ) : (
            <span className="text-muted-foreground">No price set</span>
          )}
          {next && (
            <span className="block text-xs text-muted-foreground">
              Changes to {formatMicros(next.priceMicros, currency)} on {formatTimestamp(next.effectiveFrom)}
            </span>
          )}
        </p>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">GPU memory</dt>
          <dd>{formatGiB(o.gpuMemoryMiB)}</dd>
          <dt className="text-muted-foreground">CUDA</dt>
          <dd>
            CUDA {o.cuda}
            {o.driverVersion && <span className="text-muted-foreground"> · driver {o.driverVersion}</span>}
          </dd>
          <dt className="text-muted-foreground">
            <Cpu className="mr-1 inline size-3" aria-hidden />
            Per GPU
          </dt>
          <dd>
            {formatVCPU(o.cpuPerGpuMilli)} · {formatBytes(o.memoryPerGpuBytes)} RAM
          </dd>
          <dt className="text-muted-foreground">
            <HardDrive className="mr-1 inline size-3" aria-hidden />
            Disk
          </dt>
          <dd>{o.maxDiskGiB > 0 ? `up to ${o.maxDiskGiB} GiB` : "—"}</dd>
        </dl>
        {(o.shared || o.diskNodeLocal) && (
          <div className="flex flex-wrap gap-2">
            {o.shared && <Badge variant="secondary">shared GPU</Badge>}
            {o.diskNodeLocal && (
              <Badge variant="secondary" title="Stop/Start waits for a GPU on the same node.">
                disk stays on one node
              </Badge>
            )}
          </div>
        )}
        {unavailable ? (
          <p className="text-sm text-amber-800">Unavailable: {o.unavailableReason}</p>
        ) : (
          canCreate && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {o.maxGpusPerPod === 0 && "No free GPU right now; the pod will wait for one."}
              </p>
              <Button asChild size="sm">
                <Link to={createTo}>
                  <Plus /> Create pod
                </Link>
              </Button>
            </div>
          )
        )}
      </CardContent>
    </Card>
  );
}
