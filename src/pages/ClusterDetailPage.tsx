import { useParams } from "react-router";
import { PageHeader } from "@/components/PageHeader";
import { Placeholder } from "@/components/Placeholder";

export function ClusterDetailPage() {
  const { id = "" } = useParams();
  return (
    <>
      <PageHeader title={<span className="font-mono">{id}</span>} description="Cluster details" />
      <Placeholder task="T20">Overview, Inference and Terminal tabs for this cluster.</Placeholder>
    </>
  );
}
