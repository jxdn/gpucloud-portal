// Messages for the sign-in and change-password forms (doc 10 §13): chosen by
// the hub's error code, so the wording doesn't depend on the hub's text.
import { APIError } from "../api/client.ts";
import {
  CodeAccountDisabled,
  CodeCSRF,
  CodeInvalidCredentials,
  CodeNoAccess,
  CodeProviderUnavailable,
  CodeRateLimited,
  CodeValidation,
  ProviderLocal,
  type ProviderInfo,
} from "../api/types.ts";

function retryText(err: APIError): string {
  const secs = err.retryAfter;
  if (secs === undefined) {
    return "Wait a minute and try again.";
  }
  return secs <= 1 ? "Try again in a second." : `Try again in ${secs} seconds.`;
}

/** loginErrorMessage turns a failed POST /api/v1/auth/login into text for the form. */
export function loginErrorMessage(err: unknown): string {
  if (!(err instanceof APIError)) {
    return err instanceof Error && err.message ? err.message : "Could not reach the hub.";
  }
  switch (err.code) {
    case CodeInvalidCredentials:
      return "Wrong username or password.";
    case CodeNoAccess:
      return "Your account has no access to GPU Cloud. Ask an administrator.";
    case CodeAccountDisabled:
      return "Your account is disabled. Ask an administrator.";
    case CodeProviderUnavailable:
      return "The sign-in provider is unavailable. Try again later.";
    case CodeRateLimited:
      return `Too many sign-in attempts. ${retryText(err)}`;
    case CodeCSRF:
      return "The hub rejected this page's origin. Open the portal at the hub's public URL.";
  }
  if (err.status === 429) {
    return `Too many sign-in attempts. ${retryText(err)}`;
  }
  return err.message;
}

/** changePasswordErrorMessage turns a failed POST /api/v1/auth/password into text for the form. */
export function changePasswordErrorMessage(err: unknown): string {
  if (err instanceof APIError) {
    if (err.code === CodeInvalidCredentials) {
      return "Your current password is wrong.";
    }
    if (err.code === CodeRateLimited || err.status === 429) {
      return `Too many attempts. ${retryText(err)}`;
    }
    if (err.code === CodeValidation) {
      // The hub's policy message, e.g. "newPassword: password is too common; ...".
      return err.message.replace(/^newPassword: /, "New password: ");
    }
    return err.message;
  }
  return err instanceof Error && err.message ? err.message : "Could not reach the hub.";
}

/** defaultProvider picks the provider the login form starts with: local if listed, else the first. */
export function defaultProvider(providers: ProviderInfo[]): string {
  return providers.find((p) => p.id === ProviderLocal)?.id ?? providers[0]?.id ?? ProviderLocal;
}

/** isLocalUser reports whether a user's password is managed by the hub (change password, reset). */
export function isLocalUser(u: { providerId: string } | undefined): boolean {
  return u?.providerId === ProviderLocal;
}
