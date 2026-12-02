import { Link } from "react-router";
import { Plus, SquareTerminal } from "lucide-react";
import { useBillingPrices } from "@/api/billingQueries";
import { usePods } from "@/api/podQueries";
import { PodRunning, PodDeleting } from "@/api/types";
import { ErrorAlert } from "@/components/ErrorAlert";
import { PageHeader } from "@/components/PageHeader";
import { OpenPodButtons } from "@/components/pods/OpenPodButtons";
import { PodActionButtons } from "@/components/pods/PodActionButtons";
import { PodPill } from "@/components/pods/PodPill";
import { PodSSHCopy } from "@/components/pods/PodSSHBox";
import { Loading } from "@/components/Spinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useNow } from "@/hooks/useNow";
import { formatMicros } from "@/lib/money";
import { formatGPUHours } from "@/lib/pods";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";
import { useAreaPath, useCan } from "@/hooks/useArea";

/**
 * PodsPage is /pods (spec 13 §6): the caller's GPU pods, every 5 s. Admins
 * can switch to every pod (?all=true) with an Owner column.
 */
export function PodsPage() {
  const canHere = useCan();
  const ap = useAreaPath();
  // UX-1: My pods on the user side; every user's pods in the Admin area.
  const all = canHere("allPods");
  const pods = usePods(all);
  const now = useNow();
  const currency = useBillingPrices().data?.currency;

  return (
    <>
      <PageHeader
        title={all ? "All pods" : "My pods"}
        description="GPU pods: status, terminal and logs. A stopped pod keeps its disk and uses no GPU."
        actions={
          !all && (
            <Button asChild>
              <Link to="/offers">
                <Plus /> New pod
              </Link>
            </Button>
          )
        }
      />
      {pods.isError && <ErrorAlert title="Could not load pods" error={pods.error} />}
      {pods.isPending ? (
        <Loading label="Loading pods…" />
      ) : pods.data?.length === 0 ? (
        <Card className="border-dashed shadow-none">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No pods yet. <Link className="underline" to="/offers">Pick a GPU offer</Link> to start one.
          </CardContent>
        </Card>
      ) : (
        <Card className="py-0 shadow-none">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                {all && <TableHead>Owner</TableHead>}
                <TableHead>GPUs</TableHead>
                <TableHead>Cluster / node</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">GPU-hours</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead>Age</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pods.data?.map((p) => {
                const deleting = p.phase === PodDeleting;
                return (
                  <TableRow key={p.id} className={cn(deleting && "opacity-50")}>
                    <TableCell className="font-medium">
                      <Link className="hover:underline" to={ap(`/pods/${encodeURIComponent(p.id)}`)}>
                        {p.name}
                      </Link>
                    </TableCell>
                    {all && (
                      <TableCell>
                        {p.ownerName || p.ownerId}
                        {p.orphaned && <Badge variant="outline" className="ml-2 border-amber-300 text-amber-800">orphaned</Badge>}
                      </TableCell>
                    )}
                    <TableCell>{p.gpus} × {p.model}</TableCell>
                    <TableCell>
                      {p.clusterName || p.clusterId}
                      {p.node && <span className="block text-xs text-muted-foreground">{p.node}</span>}
                    </TableCell>
                    <TableCell className="max-w-56">
                      <PodPill pod={p} withMessage />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatGPUHours(p.gpuSeconds)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMicros(p.costMicros, currency)}</TableCell>
                    <TableCell className="text-muted-foreground">{formatRelative(p.createdAt, now)}</TableCell>
                    <TableCell>
                      {!deleting && (
                        <div className="flex flex-nowrap justify-end gap-2">
                          {p.phase === PodRunning && <OpenPodButtons pod={p} size="xs" className="flex-nowrap" />}
                          {p.phase === PodRunning && <PodSSHCopy pod={p} />}
                          <PodActionButtons pod={p} only={["stop", "start"]} />
                          {p.phase === PodRunning && (
                            <Button asChild variant="outline" size="icon" className="size-8" title="Open terminal">
                              <Link to={ap(`/pods/${encodeURIComponent(p.id)}?tab=terminal`)} aria-label={`Open a terminal in ${p.name}`}>
                                <SquareTerminal />
                              </Link>
                            </Button>
                          )}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  );
}
