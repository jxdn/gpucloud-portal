import { useState, type FormEvent } from "react";
import { Play, RotateCw, Square, Trash2 } from "lucide-react";
import { errorMessage } from "@/api/errors";
import type { PodAction } from "@/api/paths";
import { useDeletePod, usePodAction } from "@/api/podQueries";
import type { Pod } from "@/api/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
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
import { destroyConfirmText, stopConfirmText } from "@/lib/billing";
import { podActions } from "@/lib/pods";

const labels: Record<PodAction, { label: string; Icon: typeof Play }> = {
  stop: { label: "Stop", Icon: Square },
  start: { label: "Start", Icon: Play },
  restart: { label: "Restart", Icon: RotateCw },
};

/**
 * PodActionButtons are Stop, Start and Restart (and, with `destroy`, Destroy)
 * for a pod, as podActions allows for its phase. The caller is the owner or
 * an admin: the hub answers 404 to anyone else.
 */
export function PodActionButtons({
  pod,
  destroy,
  only = ["stop", "start", "restart"],
  size = "sm",
}: {
  pod: Pod;
  destroy?: boolean;
  /** The actions to offer; the table rows show only Stop and Start. */
  only?: PodAction[];
  size?: "sm" | "default";
}) {
  const act = usePodAction();
  const stop = usePodAction();
  const [confirmStop, setConfirmStop] = useState(false);
  const allowed = podActions(pod.phase, true);
  const pending = act.isPending ? act.variables?.action : stop.isPending ? "stop" : undefined;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {only
        .filter((a) => allowed[a])
        .map((a) => {
          const { label, Icon } = labels[a];
          return (
            <Button
              key={a}
              variant="outline"
              size={size}
              disabled={act.isPending || stop.isPending}
              // Stop asks first: the disk is still charged (spec 13 §10.1).
              onClick={() => (a === "stop" ? setConfirmStop(true) : act.mutate({ id: pod.id, action: a }))}
            >
              {pending === a ? <Spinner /> : <Icon />} {label}
            </Button>
          );
        })}
      {destroy && allowed.destroy && <DestroyPodDialog pod={pod} size={size} />}
      <ConfirmDialog
        open={confirmStop}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmStop(false);
            stop.reset();
          }
        }}
        title={`Stop ${pod.name}?`}
        description={stopConfirmText}
        confirmLabel="Stop pod"
        pending={stop.isPending}
        error={stop.error}
        onConfirm={() => stop.mutate({ id: pod.id, action: "stop" }, { onSuccess: () => setConfirmStop(false) })}
      />
      {act.isError && (
        <p role="alert" className="w-full text-sm text-red-700">
          {errorMessage(act.error)}
        </p>
      )}
    </div>
  );
}

/** DestroyPodDialog deletes a pod and its disk after the user types its name. */
export function DestroyPodDialog({ pod, size = "sm" }: { pod: Pod; size?: "sm" | "default" }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const del = useDeletePod();
  const confirmed = typed === pod.name;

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
    if (confirmed) {
      del.mutate(pod.id, { onSuccess: () => setOpen(false) });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size={size} className="text-red-700 hover:bg-red-50 hover:text-red-800">
          <Trash2 /> Destroy
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Destroy pod {pod.name}?</DialogTitle>
          <DialogDescription>{destroyConfirmText}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="confirm-pod-name">
              Type <span className="font-mono">{pod.name}</span> to confirm
            </Label>
            <Input id="confirm-pod-name" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} autoFocus />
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
              {del.isPending && <Spinner />} Destroy pod
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
