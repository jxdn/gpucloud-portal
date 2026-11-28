import { MaxNameLen } from "../api/types.ts";

// Mirrors api.ValidName in gpucloud-api (spec 09 §5.1): a DNS label of at most
// 32 characters. The hub validates again; this only gives early feedback.
const nameRe = /^[a-z0-9]([-a-z0-9]{0,30}[a-z0-9])?$/;

/** The hub's message for an invalid cluster or endpoint name. */
export const nameRule = "must be 1-32 lowercase letters, digits or '-', starting and ending with a letter or digit";

/** isValidName reports whether s is a valid cluster or endpoint name. */
export function isValidName(s: string): boolean {
  return s.length <= MaxNameLen && nameRe.test(s);
}

/** nameError returns a message for an invalid name, or undefined if it is valid. */
export function nameError(s: string): string | undefined {
  if (s === "") {
    return "Name is required";
  }
  if (isValidName(s)) {
    return undefined;
  }
  if (s.length > MaxNameLen) {
    return `Name is too long (${s.length} characters, at most ${MaxNameLen})`;
  }
  if (/[A-Z]/.test(s)) {
    return "Use lowercase letters only";
  }
  return `Name ${nameRule}`;
}
