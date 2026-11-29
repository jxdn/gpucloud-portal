// Helpers for the admin users page (doc 10 §4.4, §13). Pure, unit tested.
import { MaxUsernameLen, RoleAdmin, RoleOperator, RoleUser, RoleViewer, type Role, type User } from "../api/types.ts";

/**
 * roles, for role selects. Not a ladder (doc 10 §2): a user sees less than a
 * viewer, so the order is by how much of the infrastructure a role sees.
 */
export const roles: Role[] = [RoleAdmin, RoleOperator, RoleViewer, RoleUser];

/** roleDescription says what a role may do (doc 10 §2), to follow "can". */
export const roleDescription: Record<string, string> = {
  [RoleAdmin]: "do everything, including managing clusters and users and using the web terminal",
  [RoleOperator]: "see the infrastructure, deploy and delete inference endpoints, and use kubectl with edit rights",
  [RoleViewer]: "see clusters, endpoints and events, call inference endpoints, and use kubectl read-only",
  [RoleUser]: "call inference endpoints and see their own usage and tokens, but see no clusters and have no kubectl",
};

/** roleTitle is a role's name for headings: "Operator". */
export function roleTitle(role: Role): string {
  return role ? role[0].toUpperCase() + role.slice(1) : role;
}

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
