import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { useDeleteInference } from "@/api/queries";
import { errorMessage } from "@/api/errors";
import type { InferenceEndpoint } from "@/api/types";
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
import { deleteEndpointConfirmed } from "@/lib/inference";

/**
 * DeleteEndpointDialog deletes an endpoint after the user types its name. The
 * hub answers 202 with phase Deleting; the agent then removes the Deployment
 * and Service, and the endpoint disappears once they are gone.
 */
export function DeleteEndpointDialog({ endpoint, onDeleted }: { endpoint: InferenceEndpoint; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const del = useDeleteInference();
  const confirmed = deleteEndpointConfirmed(typed, endpoint.name);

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
    del.mutate(endpoint.id, {
      onSuccess: () => {
        setOpen(false);
        onDeleted();
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="text-red-700 hover:bg-red-50 hover:text-red-800">
          <Trash2 /> Delete
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Delete endpoint {endpoint.name}?</DialogTitle>
          <DialogDescription>
            The model server is removed from {endpoint.clusterName || "its cluster"} and its URL stops working. Clients
            using it will get errors. Events are kept.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="confirm-endpoint-name">
              Type <span className="font-mono">{endpoint.name}</span> to confirm
            </Label>
            <Input
              id="confirm-endpoint-name"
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
              {del.isPending && <Spinner />} Delete endpoint
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
