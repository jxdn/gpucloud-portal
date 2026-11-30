// API client for the hub. The portal is served on the same origin as the hub
// (doc 11 §2.2), so every request is a relative path with same-origin
// credentials: the doc 10 session cookie goes along, nothing else is needed.
import { CodePasswordChangeRequired, type APIError as APIErrorBody } from "./types.ts";

/** APIError is thrown for every non-2xx response. */
export class APIError extends Error {
  /** HTTP status code, e.g. 404. */
  readonly status: number;
  /** Machine-readable code from the hub (`Code*` in types.ts), if any. */
  readonly code: string | undefined;
  /** Seconds from the Retry-After header (429 rate_limited), if any. */
  readonly retryAfter: number | undefined;

  constructor(status: number, message: string, code?: string, retryAfter?: number) {
    super(message);
    this.name = "APIError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export type UnauthorizedHandler = () => void;
export type PasswordChangeHandler = () => void;

/** loginPath returns the login URL that brings the user back to `next` afterwards. */
export function loginPath(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}

/**
 * safeNext returns `next` if it is a local path (so the login page can't be
 * used as an open redirect), otherwise "/".
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return "/";
  }
  return next;
}

// Doc 10 §13: on any 401 the browser goes to /login?next=<current path>.
function redirectToLogin() {
  const { pathname, search } = window.location;
  if (pathname === "/login") {
    return;
  }
  window.location.assign(loginPath(pathname + search));
}

let onUnauthorized: UnauthorizedHandler = redirectToLogin;

/** setUnauthorizedHandler replaces the global 401 hook (tests, or a router-aware handler). */
export function setUnauthorizedHandler(handler: UnauthorizedHandler) {
  onUnauthorized = handler;
}

/** resetUnauthorizedHandler restores the default redirect to /login. */
export function resetUnauthorizedHandler() {
  onUnauthorized = redirectToLogin;
}

/** changePasswordPath returns the change-password URL that brings the user back to `next` afterwards. */
export function changePasswordPath(next: string): string {
  return `/change-password?next=${encodeURIComponent(next)}`;
}

// Doc 10 §4.3: while the user must change their password, the hub answers
// 403 password_change_required to everything else; the portal sends them to
// the change-password page.
function redirectToChangePassword() {
  const { pathname, search } = window.location;
  if (pathname === "/change-password" || pathname === "/login") {
    return;
  }
  window.location.assign(changePasswordPath(pathname + search));
}

let onPasswordChangeRequired: PasswordChangeHandler = redirectToChangePassword;

/** setPasswordChangeHandler replaces the global 403 password_change_required hook. */
export function setPasswordChangeHandler(handler: PasswordChangeHandler) {
  onPasswordChangeRequired = handler;
}

/** resetPasswordChangeHandler restores the default redirect to /change-password. */
export function resetPasswordChangeHandler() {
  onPasswordChangeRequired = redirectToChangePassword;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** JSON-encoded as the request body. */
  body?: unknown;
  signal?: AbortSignal;
  /**
   * Don't run the 401 hook. The login form uses this so a wrong password is
   * shown inline instead of redirecting.
   */
  skipUnauthorizedHandler?: boolean;
}

/**
 * apiFetch calls the hub and returns the decoded JSON body as T (undefined for
 * an empty body such as 204). Errors are thrown as APIError.
 */
export async function apiFetch<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error(`apiFetch: path must be a same-origin absolute path, got ${path}`);
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: string | undefined;
  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }

  const res = await fetch(path, {
    method: opts.method ?? "GET",
    headers,
    body,
    credentials: "same-origin",
    signal: opts.signal,
  });

  const text = await res.text();
  if (!res.ok) {
    const err = parseError(res, text);
    if (res.status === 401 && !opts.skipUnauthorizedHandler) {
      onUnauthorized();
    }
    if (res.status === 403 && err.code === CodePasswordChangeRequired) {
      onPasswordChangeRequired();
    }
    throw err;
  }
  if (text === "") {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

// parseError reads the hub's `{error, code}` body. Anything else (an HTML page
// from a proxy, an empty body) becomes a generic message with the status.
// statusText is empty over HTTP/2, so it is only a bonus.
function parseError(res: Response, text: string): APIError {
  const fallback = `HTTP ${res.status} ${res.statusText}`.trim();
  const retryAfter = parseRetryAfter(res.headers.get("Retry-After"));
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object") {
      const { error, code } = parsed as Partial<APIErrorBody>;
      return new APIError(
        res.status,
        typeof error === "string" && error !== "" ? error : fallback,
        typeof code === "string" && code !== "" ? code : undefined,
        retryAfter,
      );
    }
  } catch {
    // not JSON
  }
  return new APIError(res.status, fallback, undefined, retryAfter);
}

/** parseRetryAfter reads a Retry-After header in seconds (the hub never sends an HTTP date). */
export function parseRetryAfter(v: string | null): number | undefined {
  if (v === null || !/^\d+$/.test(v.trim())) {
    return undefined;
  }
  return Number(v.trim());
}

/**
 * apiStream opens a streamed GET (pod logs) and returns the response for its
 * body reader. Errors are thrown as APIError, with the same 401 and
 * password-change hooks as apiFetch.
 */
export async function apiStream(path: string, signal?: AbortSignal): Promise<Response> {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error(`apiStream: path must be a same-origin absolute path, got ${path}`);
  }
  const res = await fetch(path, { headers: { Accept: "text/plain" }, credentials: "same-origin", signal });
  if (!res.ok) {
    const err = parseError(res, await res.text());
    if (res.status === 401) {
      onUnauthorized();
    }
    if (res.status === 403 && err.code === CodePasswordChangeRequired) {
      onPasswordChangeRequired();
    }
    throw err;
  }
  return res;
}

/** api is a small convenience layer over apiFetch. */
export const api = {
  get: <T>(path: string, signal?: AbortSignal) => apiFetch<T>(path, { signal }),
  post: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: "POST", body }),
  put: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: "PUT", body }),
  patch: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: "PATCH", body }),
  delete: <T = void>(path: string) => apiFetch<T>(path, { method: "DELETE" }),
};
