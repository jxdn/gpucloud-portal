// External endpoints (spec 12 §8): OpenAI-compatible servers outside the
// platform's clusters that users call through the hub. Pure helpers, so
// node:test can run them; the hub validates everything again.
import {
  CodeMeteringUnavailable,
  ExternalHealthReachable,
  ExternalHealthUnreachable,
  MaxAPIKeyLen,
  MaxDisplayNameLen,
  MaxModelLen,
  MaxUpstreamURLLen,
  type CreateExternalEndpointRequest,
  type ExternalEndpoint,
  type ExternalEndpointSummary,
  type ExternalHealth,
  type LiteLLMStatus,
} from "../api/types.ts";
import { nameError } from "./names.ts";
import { fieldErrors } from "./pods.ts";

/** An admin gets ExternalEndpoint; every other role the summary (no upstream URL). */
export type AnyExternal = ExternalEndpoint | ExternalEndpointSummary;

/** isFullExternal tells the admin view from the summary by its shape. */
export function isFullExternal(e: AnyExternal): e is ExternalEndpoint {
  return "upstreamURL" in e;
}

export interface HealthBadge {
  label: string;
  variant: "default" | "secondary" | "destructive" | "outline";
  className?: string;
}

/** healthBadge is the badge for an endpoint's last health check. */
export function healthBadge(h: ExternalHealth): HealthBadge {
  switch (h) {
    case ExternalHealthReachable:
      return { label: "Reachable", variant: "outline", className: "border-emerald-300 text-emerald-800" };
    case ExternalHealthUnreachable:
      return { label: "Unreachable", variant: "destructive" };
    default:
      return { label: "Unknown", variant: "secondary" };
  }
}

/** The note in the Add dialog: there is no update in v1 (spec 12 §8.1). */
export const noUpdateNote = "To change anything later, delete and add again; the ID and client URL change.";

/** The warning in the Delete dialog. */
export function deleteWarning(e: AnyExternal): string {
  return `Delete ${e.displayName || e.name}? Its client URL (${e.url}) stops working at once, and adding it again gives a new ID and URL.`;
}

/** The add dialog's fields, as typed. The API key never leaves this form state. */
export interface ExternalForm {
  name: string;
  displayName: string;
  upstreamURL: string;
  model: string;
  apiKey: string;
}

export const emptyExternalForm: ExternalForm = { name: "", displayName: "", upstreamURL: "", model: "", apiKey: "" };

const externalFields: ReadonlySet<string> = new Set(["name", "displayName", "upstreamURL", "model", "apiKey"]);

// eslint-disable-next-line no-control-regex
const controlRe = /[\u0000-\u001f\u007f]/;

/** upstreamURLError mirrors the syntax part of api.CheckUpstreamURL; the hub checks the host's IPs. */
export function upstreamURLError(raw: string): string | undefined {
  if (raw === "") {
    return "Upstream URL is required";
  }
  if (raw.length > MaxUpstreamURLLen) {
    return `Upstream URL is too long (at most ${MaxUpstreamURLLen} characters)`;
  }
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "Upstream URL is not a valid URL";
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    return "Upstream URL must be an http or https URL";
  }
  if (u.hostname === "") {
    return "Upstream URL must have a host";
  }
  if (u.username !== "" || u.password !== "" || raw.includes("@")) {
    return "Upstream URL must not contain user info; put a key in API key";
  }
  if (raw.includes("?") || raw.includes("#")) {
    return "Upstream URL must not have a query or fragment";
  }
  const host = u.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost")) {
    return "Upstream URL must not point at localhost";
  }
  return undefined;
}

/** upstreamHint nudges toward the base URL up to and including /v1. */
export function upstreamHint(raw: string): string | undefined {
  const s = raw.trim();
  if (s === "" || upstreamURLError(s) || /\/v1\/?$/.test(s)) {
    return undefined;
  }
  return "Most OpenAI-compatible servers want the base URL up to and including /v1.";
}

/** externalFormErrors checks the form before it is sent. Keys are field names. */
export function externalFormErrors(f: ExternalForm): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = nameError(f.name);
  if (name) {
    errors.name = name;
  }
  const dn = f.displayName.trim();
  if ([...dn].length > MaxDisplayNameLen || controlRe.test(dn)) {
    errors.displayName = `Display name must be at most ${MaxDisplayNameLen} printable characters`;
  }
  const url = upstreamURLError(f.upstreamURL.trim());
  if (url) {
    errors.upstreamURL = url;
  }
  const model = f.model.trim();
  if (model === "") {
    errors.model = "Model is required";
  } else if (model.length > MaxModelLen || controlRe.test(model)) {
    errors.model = `Model must be at most ${MaxModelLen} printable characters`;
  }
  if (f.apiKey.length > MaxAPIKeyLen || controlRe.test(f.apiKey) || /[ \t]/.test(f.apiKey)) {
    errors.apiKey = `API key must be at most ${MaxAPIKeyLen} printable characters without spaces`;
  }
  return errors;
}

/** buildExternalRequest trims the form; empty optional fields are left out. */
export function buildExternalRequest(f: ExternalForm): CreateExternalEndpointRequest {
  const req: CreateExternalEndpointRequest = {
    name: f.name,
    upstreamURL: f.upstreamURL.trim(),
    model: f.model.trim(),
  };
  const dn = f.displayName.trim();
  if (dn) {
    req.displayName = dn;
  }
  if (f.apiKey) {
    req.apiKey = f.apiKey;
  }
  return req;
}

/**
 * externalCreateErrors places the hub's answer to a create: a 400's
 * "field: message; …" (validation and SSRF) under its fields, a 409 under
 * name, anything else under "form".
 */
export function externalCreateErrors(status: number, message: string): Record<string, string> {
  if (status === 409) {
    return { name: message };
  }
  if (status === 400) {
    return fieldErrors(message, externalFields);
  }
  return { form: message };
}

/** The message for a 503 metering_unavailable on an external endpoint (spec 12 §8.2). */
export const meteringOffMessage =
  "External endpoints need the LiteLLM add-on. Until an admin turns it on, calls to them get 503 metering_unavailable.";

/** isMeteringUnavailable reports whether an API error code is metering_unavailable. */
export function isMeteringUnavailable(code: string | undefined): boolean {
  return code === CodeMeteringUnavailable;
}

/**
 * meteringNotice is the banner above the list: the add-on is off, or on but
 * not answering, or a call got metering_unavailable. undefined when calls work.
 */
export function meteringNotice(litellm: LiteLLMStatus | undefined, errorCodes: (string | undefined)[] = []): string | undefined {
  if (litellm && !litellm.enabled) {
    return meteringOffMessage;
  }
  if (litellm && !litellm.healthy) {
    return `The LiteLLM add-on isn't answering${litellm.message ? ` (${litellm.message})` : ""}, so calls to external endpoints get 503 metering_unavailable for now.`;
  }
  if (errorCodes.some(isMeteringUnavailable)) {
    return meteringOffMessage;
  }
  return undefined;
}
