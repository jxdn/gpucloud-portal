import type { EventFilter } from "@/api/paths";
import { useClusters, useEvents } from "@/api/queries";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Loading } from "@/components/Spinner";
import { Card } from "@/components/ui/card";
import { clusterNames } from "@/lib/clusters";
import { EventsTable } from "./EventsTable";

/**
 * EventsCard loads and shows events: all of them, or those matching the
 * filter (a cluster's, an endpoint's, an actor's or one type).
 */
export function EventsCard({ clusterId, endpointId, actor, type }: Omit<EventFilter, "limit">) {
  // Only set keys, so the query key is the same for {} and {actor: ""}.
  const filter: EventFilter = Object.fromEntries(
    Object.entries({ clusterId, endpointId, actor, type }).filter(([, v]) => v),
  );
  const events = useEvents(filter);
  const showCluster = !clusterId && !endpointId;
  const clusters = useClusters(showCluster);
  const names = showCluster ? clusterNames(clusters.data) : undefined;
  const filtered = actor || type;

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
        <Card className="border-dashed py-10 text-center text-sm text-muted-foreground shadow-none">
          {filtered ? "No events match these filters." : "No events yet."}
        </Card>
      ) : (
        <Card className="py-0">
          <EventsTable events={events.data} showCluster={showCluster} showEndpoint={!endpointId} clusterNames={names} />
        </Card>
      )}
    </div>
  );
}
