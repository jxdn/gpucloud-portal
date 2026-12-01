import { usePodTemplates } from "@/api/podQueries";
import { useSystemStatus } from "@/api/queries";
import type { Pod } from "@/api/types";
import { CopyButton } from "@/components/CopyButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMe } from "@/hooks/useMe";
import { customUserHint, loginUser, sshBox, sshCommand, sshCommands, sshNotes } from "@/lib/podSSH";
import { cn } from "@/lib/utils";

/** useSSHAccess says whether this pod gets SSH UI, and its login user (spec 13 §10.5). */
export function useSSHAccess(pod: Pod) {
  const me = useMe();
  const status = useSystemStatus();
  const box = sshBox(pod, me.data?.id, status.data?.pods?.sshEnabled);
  const templates = usePodTemplates(box.show);
  return { box, user: loginUser(pod, templates.data) };
}

/**
 * PodSSHBox is "Connect with SSH / VS Code" on pod detail: copyable hubctl
 * lines (ssh, ssh-config, cp) for the owner when the hub has SSH. Muted
 * while the pod isn't Running.
 */
export function PodSSHBox({ pod }: { pod: Pod }) {
  const { box, user } = useSSHAccess(pod);
  if (!box.show) {
    return null;
  }
  return (
    <Card className={cn("shadow-none", box.muted && "opacity-60")} aria-disabled={box.muted || undefined}>
      <CardHeader>
        <CardTitle className="text-base">Connect with SSH / VS Code</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {box.reason && <p className="text-sm font-medium">{box.reason}</p>}
        <p className="text-sm text-muted-foreground">
          {user ? (
            <>
              Logs in as <span className="font-mono">{user}</span>.
            </>
          ) : (
            customUserHint
          )}
        </p>
        <ul className="grid gap-1.5">
          {sshCommands(pod.name, user).map((line) => (
            <li key={line} className="flex min-w-0 items-center gap-2">
              <code className="min-w-0 flex-1 rounded bg-muted px-2 py-1 font-mono text-xs break-all">
                {line}
              </code>
              <CopyButton value={line} className="h-7 px-2 text-xs" />
            </li>
          ))}
        </ul>
        <ul className="grid gap-0.5 text-xs text-muted-foreground">
          {sshNotes(pod.name).map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** PodSSHCopy is My pods' "Copy SSH command" for a Running pod the viewer owns. */
export function PodSSHCopy({ pod }: { pod: Pod }) {
  const { box, user } = useSSHAccess(pod);
  if (!box.show || box.muted) {
    return null;
  }
  return <CopyButton value={sshCommand(pod.name, user)} label="SSH" className="h-7 px-2 text-xs" />;
}
