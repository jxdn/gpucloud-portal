import { EventsCard } from "@/components/events/EventsCard";
import { PageHeader } from "@/components/PageHeader";

export function EventsPage() {
  return (
    <>
      <PageHeader
        title="Events"
        description="What happened on this hub, newest first (latest 100). Sign-in and other audit events are shown to admins only."
      />
      <EventsCard />
    </>
  );
}
