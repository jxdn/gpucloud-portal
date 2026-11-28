import { useClusters, useEvents } from "@/api/queries";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Loading } from "@/components/Spinner";
import { Card } from "@/components/ui/card";
import { clusterNames } from "@/lib/clusters";
import { EventsTable } from "./EventsTable";

/** EventsCard loads and shows events, all of them or one cluster's. */
export function EventsCard({ clusterId }: { clusterId?: string }) {
  const events = useEvents(clusterId ? { clusterId } : {});
  const showCluster = !clusterId;
  const clusters = useClusters(showCluster);
  const names = showCluster ? clusterNames(clusters.data) : undefined;

  if (events.isPending) {
    return <Loading />;
  }
  if (!events.data) {
    return <ErrorAlert error={events.error} title="Could not load events" />;
  }
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {events.isError && <ErrorAlert error={events.error} title="Could not refresh events" />}
      {events.data.length === 0 ? (
        <Card className="border-dashed py-10 text-center text-sm text-muted-foreground shadow-none">No events yet.</Card>
      ) : (
        <Card className="py-0">
          <EventsTable events={events.data} showCluster={showCluster} clusterNames={names} />
        </Card>
      )}
    </div>
  );
}
