import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { safeNext } from "@/api/client";
import { useChangePassword } from "@/api/authQueries";
import { errorMessage } from "@/api/errors";
import { AuthCard, FormError } from "@/components/auth/AuthCard";
import { Loading, Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/hooks/useMe";
import { useSignOut } from "@/hooks/useSignOut";
import { changePasswordErrorMessage, isLocalUser } from "@/lib/auth";
import { newPasswordErrors, passwordPolicy, type PasswordErrors } from "@/lib/password";

/**
 * ChangePasswordPage (doc 10 §4.3, §13): current, new and confirm, with the
 * policy hint. Users who must change their password are sent here by the
 * layout and by the API client's password_change_required hook, and can't
 * leave until they have. The hub keeps this session and ends the others.
 */
export function ChangePasswordPage() {
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const navigate = useNavigate();
  const me = useMe();
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<PasswordErrors>({});

  if (me.isPending) {
    return <Loading />;
  }
  if (!me.data) {
    return (
      <AuthCard title="Change password">
        <FormError>{errorMessage(me.error)}</FormError>
      </AuthCard>
    );
  }
  const user = me.data;
  const forced = user.mustChangePassword;

  if (!isLocalUser(user)) {
    return (
      <AuthCard title="Change password" description="Your password is managed by your organisation's directory.">
        <Button asChild variant="outline" className="w-full">
          <Link to={next}>Back</Link>
        </Button>
      </AuthCard>
    );
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const errs = newPasswordErrors({ username: user.username, current, next: newPassword, confirm });
    setErrors(errs);
    if (Object.keys(errs).length > 0 || change.isPending) {
      return;
    }
    change.mutate(
      { currentPassword: current, newPassword },
      {
        onSuccess: () => {
          setCurrent("");
          setNewPassword("");
          setConfirm("");
          navigate(next, { replace: true });
        },
      },
    );
  }

  return (
    <AuthCard
      title={forced ? "Choose a new password" : "Change password"}
      description={
        forced
          ? `Signed in as ${user.username}. Your password was set by an administrator; choose your own to continue.`
          : `Signed in as ${user.username}. Your other sessions will be signed out.`
      }
    >
      <form onSubmit={submit} className="grid gap-4" noValidate>
        {/* Lets password managers file the new password under the right account. */}
        <input type="text" name="username" autoComplete="username" value={user.username} readOnly hidden />
        <PasswordField
          id="pw-current"
          label={forced ? "Temporary password" : "Current password"}
          autoComplete="current-password"
          value={current}
          onChange={setCurrent}
          error={errors.current}
          autoFocus
        />
        <PasswordField
          id="pw-new"
          label="New password"
          autoComplete="new-password"
          value={newPassword}
          onChange={setNewPassword}
          error={errors.next}
          hint={passwordPolicy}
        />
        <PasswordField
          id="pw-confirm"
          label="Confirm new password"
          autoComplete="new-password"
          value={confirm}
          onChange={setConfirm}
          error={errors.confirm}
        />
        {change.isError && <FormError>{changePasswordErrorMessage(change.error)}</FormError>}
        <Button type="submit" disabled={change.isPending}>
          {change.isPending && <Spinner />} Change password
        </Button>
        {forced ? (
          <SignOutLink />
        ) : (
          <Button asChild variant="ghost">
            <Link to={next}>Cancel</Link>
          </Button>
        )}
      </form>
    </AuthCard>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  autoComplete,
  autoFocus,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  autoComplete: string;
  autoFocus?: boolean;
}) {
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="password"
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
      />
      {error && (
        <p id={`${id}-error`} className="text-xs text-red-700">
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

function SignOutLink() {
  const { signOut, pending } = useSignOut();
  return (
    <Button type="button" variant="ghost" onClick={signOut} disabled={pending}>
      Sign out instead
    </Button>
  );
}
