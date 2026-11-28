// Helpers for the admin users page (doc 10 §4.4, §13). Pure, unit tested.
import { MaxUsernameLen, RoleAdmin, RoleOperator, RoleViewer, type Role, type User } from "../api/types.ts";

/** roles, most privileged first, for role selects. */
export const roles: Role[] = [RoleAdmin, RoleOperator, RoleViewer];

/** roleDescription says what a role may do (doc 10 §2). */
export const roleDescription: Record<string, string> = {
  [RoleAdmin]: "do everything, including managing clusters and users and using the web terminal",
  [RoleOperator]: "deploy and delete inference endpoints, and use kubectl with edit rights",
  [RoleViewer]: "view everything and call inference endpoints, and use kubectl read-only",
};

/** normalizeUsername mirrors api.NormalizeUsername: trimmed and lowercase. */
export function normalizeUsername(s: string): string {
  return s.trim().toLowerCase();
}

// Mirrors api.ValidUsername in gpucloud-api.
const usernameRe = /^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/;

/** usernameError checks a new local username after normalizing it; undefined if valid. */
export function usernameError(raw: string): string | undefined {
  const s = normalizeUsername(raw);
  if (s === "") {
    return "Username is required";
  }
  if (s.length > MaxUsernameLen) {
    return `Username is too long (at most ${MaxUsernameLen} characters)`;
  }
  if (!usernameRe.test(s)) {
    return "Use lowercase letters, digits, '.', '_' or '-', starting and ending with a letter or digit";
  }
  return undefined;
}

export type UserStatus = { label: string; tone: "ok" | "warn" | "off" };

/** userStatus is the status column: Disabled wins over a pending password change. */
export function userStatus(u: Pick<User, "disabled" | "mustChangePassword">): UserStatus {
  if (u.disabled) {
    return { label: "Disabled", tone: "off" };
  }
  if (u.mustChangePassword) {
    return { label: "Must change password", tone: "warn" };
  }
  return { label: "Active", tone: "ok" };
}
