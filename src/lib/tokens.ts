// API token helpers for the tokens page (doc 10 §7). Pure, unit tested.
import { MaxTokenNameLen } from "../api/types.ts";

/** tokenDisplay is how a token is shown without its secret: hub_pat_<prefix>… */
export function tokenDisplay(prefix: string): string {
  return `hub_pat_${prefix}…`;
}

/** ExpiryOption is one choice in the create-token form; value is a Go duration for expiresIn. */
export interface ExpiryOption {
  value: string;
  label: string;
}

/**
 * expiryOptions for a new token. "" lets the hub pick its default
 * (HUB_TOKEN_DEFAULT_TTL, 90 days unless changed); "0" (no expiry) is refused
 * unless the hub sets HUB_TOKEN_ALLOW_NO_EXPIRY.
 */
export const expiryOptions: ExpiryOption[] = [
  { value: "168h", label: "7 days" },
  { value: "720h", label: "30 days" },
  { value: "", label: "Hub default (90 days unless changed)" },
  { value: "4320h", label: "180 days" },
  { value: "8760h", label: "1 year (the maximum)" },
  { value: "0", label: "No expiry (only if the hub allows it)" },
];

/** tokenNameError mirrors the hub's token name check: required, at most 64 characters. */
export function tokenNameError(name: string): string | undefined {
  const n = name.trim();
  if (n === "") {
    return "Name is required";
  }
  if (Array.from(n).length > MaxTokenNameLen) {
    return `Name is too long (at most ${MaxTokenNameLen} characters)`;
  }
  return undefined;
}

/** isExpired reports whether a token's expiry has passed. No expiry never expires. */
export function isExpired(expiresAt: string | undefined, now: number = Date.now()): boolean {
  if (!expiresAt) {
    return false;
  }
  const t = Date.parse(expiresAt);
  return !Number.isNaN(t) && t <= now;
}

function span(ms: number): string {
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) {
    return "less than a minute";
  }
  if (mins < 60) {
    return `${mins}m`;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 48) {
    return `${hours}h`;
  }
  // Rounded: a token created for 7 days reads "in 7d", not "in 6d".
  return `${Math.round(ms / 86_400_000)}d`;
}

/**
 * formatExpiry renders a token's expiry relative to now: "never",
 * "in 89d", "in 5h", "in 12m", "in less than a minute", "expired 3d ago".
 */
export function formatExpiry(expiresAt: string | undefined, now: number = Date.now()): string {
  if (!expiresAt) {
    return "never";
  }
  const t = Date.parse(expiresAt);
  if (Number.isNaN(t)) {
    return "unknown";
  }
  if (t <= now) {
    const ago = span(now - t);
    return ago === "less than a minute" ? "expired just now" : `expired ${ago} ago`;
  }
  return `in ${span(t - now)}`;
}

/**
 * tokenClients names what a token is for. A role without kubectl (user,
 * doc 10 §2) gets no kubectl hint.
 */
export function tokenClients(kubectl: boolean): string {
  return kubectl ? "hubctl, kubectl and OpenAI-compatible clients" : "hubctl and OpenAI-compatible clients";
}
