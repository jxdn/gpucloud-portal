import { useState } from "react";
import { Link } from "react-router";
import { Plus } from "lucide-react";
import { useCluster, useCreateCluster } from "@/api/queries";
import { ClusterConnected } from "@/api/types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { AddClusterForm } from "./AddClusterForm";
import { InstallInstructions } from "./InstallInstructions";

/**
 * AddClusterDialog (spec 09 §11.2): name → install command with copy button
 * → wait (polling every 2 s) until the agent connects → link to the cluster.
 *
 * The create response holds the agent token. It lives only in the mutation's
 * state, is never cached, and is dropped (reset) when the dialog closes.
 */
export function AddClusterDialog() {
  const [open, setOpen] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const create = useCreateCluster();
  const created = create.data;
  const cluster = useCluster(created?.cluster.id ?? "", { waitForConnected: true, enabled: created !== undefined });
  const connected = cluster.data?.status === ClusterConnected;

  function close() {
    setOpen(false);
    setConfirmClose(false);
    create.reset();
  }

  function onOpenChange(next: boolean) {
    if (next) {
      setOpen(true);
    } else if (created && !connected) {
      setConfirmClose(true); // the command can't be shown again
    } else {
      close();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> Add cluster
        </Button>
      </DialogTrigger>
      <DialogContent className={created ? "sm:max-w-2xl" : undefined}>
        <DialogHeader>
          <DialogTitle>{created ? `Connect ${created.cluster.name}` : "Add cluster"}</DialogTitle>
          <DialogDescription>
            {created
              ? "Install the agent on the cluster. It connects back to this hub over HTTPS; no inbound access to the cluster is needed."
              : "Register a Kubernetes cluster. You will get a command that installs the agent on it."}
          </DialogDescription>
        </DialogHeader>

        {!created ? (
          <AddClusterForm
            onSubmit={(name) => create.mutate({ name })}
            pending={create.isPending}
            serverError={create.error}
          />
        ) : (
          <>
            <InstallInstructions created={created} current={cluster.data} />
            {confirmClose && !connected ? (
              <Alert variant="warning">
                <AlertDescription className="gap-3">
                  <p>
                    Close without connecting? The install command and its token can't be shown again. The cluster stays
                    Pending until an agent connects.
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setConfirmClose(false)}>
                      Keep open
                    </Button>
                    <Button size="sm" variant="destructive" onClick={close}>
                      Close anyway
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            ) : (
              <DialogFooter>
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  {connected ? "Done" : "Close"}
                </Button>
                {connected && (
                  <Button asChild onClick={close}>
                    <Link to={`/admin/clusters/${encodeURIComponent(created.cluster.id)}`}>Open cluster</Link>
                  </Button>
                )}
              </DialogFooter>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
