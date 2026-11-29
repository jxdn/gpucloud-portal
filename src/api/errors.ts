import { APIError } from "./client.ts";
import { CodeConflict, CodeForbidden, CodeLastAdmin, CodeNoKubeAccess, CodeNotFound } from "./types.ts";

/**
 * errorMessage turns a thrown value into text for the UI. Hub errors keep the
 * hub's own message; a 403 says it is a permission problem, since the hub's
 * message ("forbidden") alone is terse.
 */
export function errorMessage(err: unknown): string {
  if (err instanceof APIError) {
    if (err.code === CodeNoKubeAccess) {
      return "Your role has no kubectl access.";
    }
    if (err.status === 403 && err.code === CodeForbidden) {
      return `You don't have permission to do this (${err.message}).`;
    }
    if (err.code === CodeLastAdmin) {
      return "Refused: this would leave no enabled local administrator. Enable another local admin, or make another local user an admin, first.";
    }
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "Something went wrong.";
}

/** isNotFound reports whether err is the hub's 404. */
export function isNotFound(err: unknown): boolean {
  return err instanceof APIError && (err.status === 404 || err.code === CodeNotFound);
}

/** isConflict reports whether err is the hub's 409 (e.g. a name already taken). */
export function isConflict(err: unknown): boolean {
  return err instanceof APIError && (err.status === 409 || err.code === CodeConflict);
}
