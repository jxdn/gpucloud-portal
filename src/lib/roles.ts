import { RoleAdmin, RoleOperator, type Role } from "@/api/types";

// Role checks for showing or hiding UI (doc 10 §13). The hub enforces every
// permission itself; hiding a button is not security.
export function isAdmin(role: Role | undefined): boolean {
  return role === RoleAdmin;
}

export function isOperatorOrAbove(role: Role | undefined): boolean {
  return role === RoleAdmin || role === RoleOperator;
}
