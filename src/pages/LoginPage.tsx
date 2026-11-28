import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { changePasswordPath, safeNext } from "@/api/client";
import { useLogin, useProviders } from "@/api/authQueries";
import { errorMessage } from "@/api/errors";
import { AuthCard, FormError } from "@/components/auth/AuthCard";
import { Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { defaultProvider, loginErrorMessage } from "@/lib/auth";

/**
 * LoginPage (doc 10 §13): provider select (hidden when there is only one),
 * username, password. Errors are shown inline by the hub's error code. After
 * signing in the user returns to `next` (a local path only, see safeNext), or
 * goes to the change-password page first when the hub requires it.
 */
export function LoginPage() {
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const navigate = useNavigate();
  const providers = useProviders();
  const login = useLogin();
  const [provider, setProvider] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const list = providers.data ?? [];
  const selected = provider || defaultProvider(list);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (username.trim() === "" || password === "" || login.isPending) {
      return;
    }
    login.mutate(
      { provider: selected, username: username.trim(), password },
      {
        onSuccess: (res) => {
          setPassword("");
          navigate(res.user.mustChangePassword ? changePasswordPath(next) : next, { replace: true });
        },
        onError: () => setPassword(""),
      },
    );
  }

  return (
    <AuthCard title="Sign in to NUS-IT GPU Cloud">
      <form onSubmit={submit} className="grid gap-4" noValidate>
        {providers.isError && <FormError>Could not load the sign-in options: {errorMessage(providers.error)}</FormError>}
        {list.length > 1 && (
          <div className="grid gap-2">
            <Label htmlFor="login-provider">Sign in with</Label>
            <NativeSelect id="login-provider" value={selected} onChange={(e) => setProvider(e.target.value)}>
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName || p.id}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="login-username">Username</Label>
          <Input
            id="login-username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="login-password">Password</Label>
          <Input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {login.isError && <FormError>{loginErrorMessage(login.error)}</FormError>}
        <Button type="submit" disabled={login.isPending || username.trim() === "" || password === ""}>
          {login.isPending && <Spinner />} Sign in
        </Button>
      </form>
    </AuthCard>
  );
}
