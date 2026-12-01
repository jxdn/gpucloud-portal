// SSH and VS Code access to a GPU pod through hubctl (spec 13 §10.4–10.5).
// The lines hold only the pod's name (and a login user): never a token, a
// ticket URL or the Jupyter token.
import { PodRunning, SSHPort, type Pod, type PodTemplate } from "../api/types.ts";

export interface SSHBox {
  show: boolean;
  /** Visible but greyed out, with `reason`, while the pod isn't Running. */
  muted: boolean;
  reason?: string;
}

/**
 * sshBox: shown when the hub has SSH (sshEnabled) and the viewer owns the
 * pod. An admin looking at another user's pod doesn't get it, as with Open.
 * While sshEnabled is still loading (undefined) nothing shows.
 */
export function sshBox(pod: Pick<Pod, "ownerId" | "phase">, meId: string | undefined, sshEnabled: boolean | undefined): SSHBox {
  if (!sshEnabled || !meId || pod.ownerId !== meId) {
    return { show: false, muted: false };
  }
  return pod.phase === PodRunning ? { show: true, muted: false } : { show: true, muted: true, reason: "Start the pod to connect" };
}

/** loginUser is the pod template's SSH user, or undefined (a custom image, or an unknown template). */
export function loginUser(pod: Pick<Pod, "template">, templates: Pick<PodTemplate, "id" | "user">[] | undefined): string | undefined {
  return templates?.find((t) => t.id === pod.template)?.user || undefined;
}

/** The placeholder for the login user when the template has none. */
export const userPlaceholder = "<user>";

export const customUserHint = "Custom image: give the login user with --user.";

/** sshCommand is `hubctl pod ssh <name>`, with --user when the template has no user. */
export function sshCommand(name: string, user?: string): string {
  return user ? `hubctl pod ssh ${name}` : `hubctl pod ssh ${name} --user ${userPlaceholder}`;
}

/** sshCommands are the box's copyable lines: ssh, ssh-config, and cp both ways. */
export function sshCommands(name: string, user?: string): string[] {
  const u = user ? "" : ` --user ${userPlaceholder}`;
  return [
    sshCommand(name, user),
    `hubctl pod ssh-config ${name}${u} >> ~/.ssh/config`,
    `hubctl pod cp ./data ${name}:/workspace/`,
    `hubctl pod cp ${name}:/workspace/results ./results`,
  ];
}

/**
 * sshNotes are the short notes under the lines. VS Code connects to the Host
 * that ssh-config writes, hubctl-<pod name>.
 */
export function sshNotes(name: string): string[] {
  return [
    "First connect: ssh asks you to accept the pod's host key. Type yes; it stays the same across restarts.",
    `VS Code: install Remote-SSH, then connect to host hubctl-${name} after adding the ssh-config block.`,
    "Your key is sent to the pod on each connect (~/.ssh/id_ed25519.pub by default; -i picks another).",
    "Needs hubctl signed in to this hub.",
  ];
}

/** The create form's message for the SSH port, the same as the hub's. */
export const reservedPortMessage = `port ${SSHPort} is reserved for SSH`;

/** reservedPortError says whether a pod may not declare this port. */
export function reservedPortError(port: number): string | undefined {
  return port === SSHPort ? reservedPortMessage : undefined;
}
