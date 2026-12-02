import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Trash2 } from "lucide-react";
import { useDeleteCluster } from "@/api/queries";
import { errorMessage } from "@/api/errors";
import type { Cluster } from "@/api/types";
import { CodeBlock } from "@/components/CodeBlock";
import { Spinner } from "@/components/Spinner";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { agentUninstallCommand, deleteConfirmed } from "@/lib/clusters";

/**
 * DeleteClusterDialog removes a cluster from the hub after the user types its
 * name. The hub does not uninstall the agent (spec 09 §6.5), so the dialog
 * shows the command that does.
 */
export function DeleteClusterDialog({ cluster }: { cluster: Cluster }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const del = useDeleteCluster();
  const navigate = useNavigate();
  const confirmed = deleteConfirmed(typed, cluster.name);

  function onOpenChange(next: boolean) {
    if (del.isPending) {
      return;
    }
    setOpen(next);
    if (!next) {
      setTyped("");
      del.reset();
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!confirmed) {
      return;
    }
    del.mutate(cluster.id, { onSuccess: () => navigate("/admin/clusters", { replace: true }) });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="text-red-700 hover:bg-red-50 hover:text-red-800">
          <Trash2 /> Delete
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Delete cluster {cluster.name}?</DialogTitle>
          <DialogDescription>
            The hub forgets this cluster and its inference endpoints, closes the agent's connection and stops accepting
            its token. Events are kept.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 text-sm">
          <p>
            This does <strong>not</strong> uninstall anything from the cluster. To remove the agent, run this against
            the cluster afterwards:
          </p>
          <CodeBlock code={agentUninstallCommand} label="Uninstall command" />
        </div>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="confirm-name">
              Type <span className="font-mono">{cluster.name}</span> to confirm
            </Label>
            <Input
              id="confirm-name"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              autoFocus
            />
            {del.isError && (
              <p role="alert" className="text-sm text-red-700">
                {errorMessage(del.error)}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={del.isPending}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={!confirmed || del.isPending}>
              {del.isPending && <Spinner />} Delete cluster
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
