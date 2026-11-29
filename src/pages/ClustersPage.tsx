import { Server } from "lucide-react";
import { useClusters, useInferenceList } from "@/api/queries";
import { AddClusterDialog } from "@/components/clusters/AddClusterDialog";
import { ClustersTable } from "@/components/clusters/ClustersTable";
import { ErrorAlert } from "@/components/ErrorAlert";
import { PageHeader } from "@/components/PageHeader";
import { Loading } from "@/components/Spinner";
import { Card } from "@/components/ui/card";
import { useMe } from "@/hooks/useMe";
import { endpointCounts } from "@/lib/inference";
import { can } from "@/lib/roles";

export function ClustersPage() {
  const me = useMe();
  const clusters = useClusters();
  const endpoints = useInferenceList();
  // Adding a cluster is admin-only (doc 10 §2); the hub enforces it too.
  const canAdd = can(me.data?.role, "manageClusters");

  return (
    <>
      <PageHeader
        title="Clusters"
        description="Kubernetes clusters connected to this hub through the agent."
        actions={canAdd && <AddClusterDialog />}
      />
      {clusters.isError && (
        <div className="mb-4">
          <ErrorAlert error={clusters.error} title={clusters.data ? "Could not refresh clusters" : "Could not load clusters"} />
        </div>
      )}
      {clusters.isPending ? (
        <Loading />
      ) : !clusters.data ? null : clusters.data.length === 0 ? (
        <EmptyState canAdd={canAdd} />
      ) : (
        <Card className="py-0">
          <ClustersTable clusters={clusters.data} endpointCounts={endpoints.data ? endpointCounts(endpoints.data) : undefined} />
        </Card>
      )}
    </>
  );
}

function EmptyState({ canAdd }: { canAdd: boolean }) {
  return (
    <Card className="items-center border-dashed py-12 text-center shadow-none">
      <Server className="size-8 text-muted-foreground" />
      <div>
        <p className="font-medium">No clusters yet</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {canAdd
            ? "Add a cluster, then run the install command on it to connect its agent."
            : "An admin adds clusters. They will show up here once added."}
        </p>
      </div>
      {canAdd && <AddClusterDialog />}
    </Card>
  );
}
