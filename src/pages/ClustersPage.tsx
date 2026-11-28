import { Plus } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Placeholder } from "@/components/Placeholder";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/useMe";
import { isAdmin } from "@/lib/roles";

export function ClustersPage() {
  const me = useMe();
  return (
    <>
      <PageHeader
        title="Clusters"
        description="Kubernetes clusters connected to this hub through the agent."
        actions={
          isAdmin(me.data?.role) && (
            <Button disabled>
              <Plus /> Add cluster
            </Button>
          )
        }
      />
      <Placeholder task="T20">Cluster list with status, Kubernetes version, nodes, GPUs and last seen.</Placeholder>
    </>
  );
}
