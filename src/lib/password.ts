// Password policy hints (doc 10 §4.1). The hub enforces the policy, including
// the common-password list; this only gives early feedback in the forms.

export const minPasswordLen = 12;
export const maxPasswordLen = 128;

/** passwordPolicy is the hint shown under new-password fields. */
export const passwordPolicy = `At least ${minPasswordLen} characters, not your username, not a common password. No other rules: a long passphrase is best.`;

/** runeCount counts characters the way the hub does (code points, not UTF-16 units). */
export function runeCount(s: string): number {
  return Array.from(s).length;
}

export interface NewPasswordInput {
  username: string;
  current: string;
  next: string;
  confirm: string;
}

export type PasswordErrors = Partial<Record<"current" | "next" | "confirm", string>>;

/**
 * newPasswordErrors checks a change-password form. An empty result means the
 * form can be sent. The hub still checks the common-password list.
 */
export function newPasswordErrors(f: NewPasswordInput): PasswordErrors {
  const errs: PasswordErrors = {};
  if (f.current === "") {
    errs.current = "Enter your current password";
  }
  const n = runeCount(f.next);
  if (f.next === "") {
    errs.next = "Enter a new password";
  } else if (n < minPasswordLen) {
    errs.next = `Use at least ${minPasswordLen} characters (${n} so far)`;
  } else if (n > maxPasswordLen) {
    errs.next = `Use at most ${maxPasswordLen} characters`;
  } else if (f.username !== "" && f.next.trim().toLowerCase() === f.username.trim().toLowerCase()) {
    errs.next = "The password must not be your username";
  } else if (f.next === f.current) {
    errs.next = "Choose a password different from the current one";
  }
  if (f.confirm !== f.next && !errs.next) {
    errs.confirm = "The passwords don't match";
  }
  return errs;
}
