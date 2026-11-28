import { PageHeader } from "@/components/PageHeader";
import { Placeholder } from "@/components/Placeholder";

export function EventsPage() {
  return (
    <>
      <PageHeader title="Events" description="What happened on this hub, newest first." />
      <Placeholder task="T20">Global event list with links to clusters and endpoints.</Placeholder>
    </>
  );
}
