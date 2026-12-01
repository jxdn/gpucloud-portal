import { useState, type FormEvent } from "react";
import { APIError } from "@/api/client";
import { errorMessage } from "@/api/errors";
import { useBillingPrices, useSetPrice } from "@/api/billingQueries";
import { CodeValidation, PriceKindDisk, PriceKindGPU, type BillingPrice, type BillingPricesResponse, type PriceKind } from "@/api/types";
import { ErrorAlert } from "@/components/ErrorAlert";
import { PageHeader } from "@/components/PageHeader";
import { Loading, Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { currentPrice, effectiveFromISO, priceChangeNote } from "@/lib/billing";
import { formatMicros, parseDollarsToMicros } from "@/lib/money";
import { fieldErrors, offerModels } from "@/lib/pods";
import { formatTimestamp } from "@/lib/time";

const unit = (k: PriceKind) => (k === PriceKindDisk ? "per GiB-month" : "per GPU-hour");
const what = (p: Pick<BillingPrice, "kind" | "model">) => (p.kind === PriceKindDisk ? "Disk" : `GPU ${p.model ?? ""}`);

/** BillingPricesPage is /admin/billing (spec 13 §10.1): prices in effect, announced and past; set a price. */
export function BillingPricesPage() {
  const prices = useBillingPrices();
  if (prices.isPending) {
    return <Loading />;
  }
  if (prices.isError) {
    return <ErrorAlert title="Could not load prices" error={prices.error} />;
  }
  const r = prices.data;
  const rows: { kind: PriceKind; model?: string }[] = [...offerModels.map((m) => ({ kind: PriceKindGPU, model: m })), { kind: PriceKindDisk }];
  return (
    <>
      <PageHeader title="Billing" description={`GPU pod prices in ${r.currency}. ${priceChangeNote}`} />
      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-6">
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">Current prices</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>What</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead>Since</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((x) => {
                    const p = currentPrice(r, x.kind, x.model);
                    return (
                      <TableRow key={x.model ?? "disk"}>
                        <TableCell>{what(x)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p ? `${formatMicros(p.priceMicros, r.currency)} ${unit(x.kind)}` : <span className="text-muted-foreground">no price set</span>}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{p ? formatTimestamp(p.effectiveFrom) : "—"}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <PriceList title="Upcoming" prices={[...(r.upcoming ?? [])].sort((a, b) => Date.parse(a.effectiveFrom) - Date.parse(b.effectiveFrom))} r={r} empty="No announced changes." />
          <PriceList title="History" prices={r.history ?? []} r={r} empty="No prices yet." />
        </div>
        <SetPriceForm currency={r.currency} />
      </div>
    </>
  );
}

function PriceList({ title, prices, r, empty }: { title: string; prices: BillingPrice[]; r: BillingPricesResponse; empty: string }) {
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {prices.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>What</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead>Effective from</TableHead>
                <TableHead>Set by</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {prices.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{what(p)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMicros(p.priceMicros, r.currency)} {unit(p.kind)}
                  </TableCell>
                  <TableCell>{formatTimestamp(p.effectiveFrom)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {p.createdBy || "—"} · {formatTimestamp(p.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

const priceFields: ReadonlySet<string> = new Set(["kind", "model", "priceMicros", "effectiveFrom"]);

function SetPriceForm({ currency }: { currency: string }) {
  const set = useSetPrice();
  const [kind, setKind] = useState<PriceKind>(PriceKindGPU);
  const [model, setModel] = useState(offerModels[1]);
  const [price, setPrice] = useState("");
  const [from, setFrom] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<string>();

  function submit(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    const p = parseDollarsToMicros(price);
    if ("error" in p) {
      local.priceMicros = p.error;
    }
    const eff = effectiveFromISO(from, Date.now());
    if ("error" in eff) {
      local.effectiveFrom = eff.error;
    }
    setErrors(local);
    setDone(undefined);
    if ("error" in p || "error" in eff) {
      return;
    }
    set.mutate(
      { kind, model: kind === PriceKindGPU ? model : undefined, priceMicros: p.micros, effectiveFrom: eff.iso },
      {
        onSuccess: (saved) => {
          setDone(`${what(saved)}: ${formatMicros(saved.priceMicros, currency)} ${unit(saved.kind)} from ${formatTimestamp(saved.effectiveFrom)}.`);
          setPrice("");
          setFrom("");
        },
        onError: (err) =>
          setErrors(err instanceof APIError && err.code === CodeValidation ? fieldErrors(err.message, priceFields) : { form: errorMessage(err) }),
      },
    );
  }

  return (
    <Card className="h-fit shadow-none">
      <CardHeader>
        <CardTitle className="text-base">Set price</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <div className="grid gap-1.5">
            <Label htmlFor="p-kind">Kind</Label>
            <NativeSelect id="p-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value={PriceKindGPU}>GPU (per GPU-hour)</option>
              <option value={PriceKindDisk}>Disk (per GiB-month)</option>
            </NativeSelect>
            {errors.kind && <p className="text-sm text-red-700">{errors.kind}</p>}
          </div>
          {kind === PriceKindGPU && (
            <div className="grid gap-1.5">
              <Label htmlFor="p-model">Model</Label>
              <NativeSelect id="p-model" value={model} onChange={(e) => setModel(e.target.value)}>
                {offerModels.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </NativeSelect>
              {errors.model && <p className="text-sm text-red-700">{errors.model}</p>}
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="p-price">Price ({currency})</Label>
            <Input id="p-price" inputMode="decimal" placeholder="2.50" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={!!errors.priceMicros} />
            {errors.priceMicros && <p className="text-sm text-red-700">{errors.priceMicros}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="p-from">Effective from</Label>
            <Input id="p-from" type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} aria-invalid={!!errors.effectiveFrom} />
            <p className="text-xs text-muted-foreground">Empty: now. In your browser's time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
            {errors.effectiveFrom && <p className="text-sm text-red-700">{errors.effectiveFrom}</p>}
          </div>
          {errors.form && (
            <p role="alert" className="text-sm text-red-700">
              {errors.form}
            </p>
          )}
          {done && (
            <p role="status" className="text-sm text-emerald-700">
              Saved. {done}
            </p>
          )}
          <Button type="submit" disabled={set.isPending}>
            {set.isPending && <Spinner />} Set price
          </Button>
          <p className="text-xs text-muted-foreground">{priceChangeNote}</p>
        </form>
      </CardContent>
    </Card>
  );
}
