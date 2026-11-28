// Event filter helpers for the Events page (doc 10 §14).

/** Event types from spec 09 §6.4 and doc 10 §14, offered in the type filter. */
export const resourceEventTypes = [
  "cluster.created",
  "cluster.connected",
  "cluster.disconnected",
  "cluster.deleted",
  "cluster.apply_error",
  "endpoint.created",
  "endpoint.phase_changed",
  "endpoint.delete_requested",
  "endpoint.deleted",
] as const;

/** Admin-only event types: the hub hides them from operators and viewers. */
export const adminEventTypes = [
  "shell.opened",
  "shell.closed",
  "k8s.request",
  "auth.login_succeeded",
  "auth.login_failed",
  "auth.login_denied",
  "auth.logout",
  "auth.password_changed",
  "auth.bootstrap_admin_created",
  "auth.user_created",
  "auth.user_updated",
  "auth.user_deleted",
  "auth.password_reset",
  "auth.role_changed",
  "auth.user_deprovisioned",
  "auth.token_created",
  "auth.token_revoked",
  "auth.provider_unavailable",
] as const;

/** eventTypeOptions lists the types a user can see. */
export function eventTypeOptions(admin: boolean): string[] {
  return admin ? [...resourceEventTypes, ...adminEventTypes] : [...resourceEventTypes];
}

/** actorOptions lists the distinct actors of the given events, sorted, plus `current` if set. */
export function actorOptions(events: readonly { actor?: string }[] | undefined, current = ""): string[] {
  const set = new Set<string>();
  for (const e of events ?? []) {
    if (e.actor) {
      set.add(e.actor);
    }
  }
  if (current) {
    set.add(current);
  }
  return [...set].sort();
}
