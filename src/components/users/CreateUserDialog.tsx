import { useState, type FormEvent } from "react";
import { UserPlus } from "lucide-react";
import { useCreateUser } from "@/api/authQueries";
import { errorMessage } from "@/api/errors";
import { MaxDisplayNameLen, MaxEmailLen, RoleViewer, type Role } from "@/api/types";
import { SecretValue } from "@/components/SecretValue";
import { Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { passwordPolicy } from "@/lib/password";
import { normalizeUsername, roleDescription, roles, usernameError } from "@/lib/users";

/**
 * CreateUserDialog creates a local user (doc 10 §4.4). The hub generates a
 * temporary password unless one is given, and returns it once; the user must
 * change it at first sign-in.
 */
export function CreateUserDialog() {
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>(RoleViewer);
  const [tempPassword, setTempPassword] = useState("");
  const [touched, setTouched] = useState(false);
  const create = useCreateUser();
  const userErr = usernameError(username);
  const created = create.data;

  function onOpenChange(next: boolean) {
    if (create.isPending) {
      return;
    }
    setOpen(next);
    if (!next) {
      setUsername("");
      setDisplayName("");
      setEmail("");
      setRole(RoleViewer);
      setTempPassword("");
      setTouched(false);
      create.reset();
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (userErr || create.isPending) {
      return;
    }
    create.mutate(
      {
        username: normalizeUsername(username),
        displayName: displayName.trim() || undefined,
        email: email.trim() || undefined,
        role,
        temporaryPassword: tempPassword || undefined,
      },
      { onSuccess: () => setTempPassword("") },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus /> Create local user
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{created ? `User ${created.user.username} created` : "Create local user"}</DialogTitle>
          <DialogDescription>
            {created
              ? `Role ${created.user.role}. They must choose their own password when they first sign in.`
              : "A user who signs in with a username and password stored in the hub."}
          </DialogDescription>
        </DialogHeader>
        {created ? (
          <>
            <SecretValue
              value={created.temporaryPassword}
              label="Temporary password"
              warning="Copy it now: you won't see it again. Give it to the user over a safe channel."
            />
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} className="grid gap-4" noValidate>
            <div className="grid gap-2">
              <Label htmlFor="user-username">Username</Label>
              <Input
                id="user-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onBlur={() => setTouched(true)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                aria-invalid={touched && userErr ? true : undefined}
              />
              {touched && userErr && <p className="text-xs text-red-700">{userErr}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="user-display">Display name (optional)</Label>
                <Input
                  id="user-display"
                  value={displayName}
                  maxLength={MaxDisplayNameLen}
                  onChange={(e) => setDisplayName(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="user-email">Email (optional)</Label>
                <Input
                  id="user-email"
                  type="email"
                  value={email}
                  maxLength={MaxEmailLen}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="user-role">Role</Label>
              <NativeSelect id="user-role" value={role} onChange={(e) => setRole(e.target.value)}>
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </NativeSelect>
              <p className="text-xs text-muted-foreground">Can {roleDescription[role]}.</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="user-temp">Temporary password (optional)</Label>
              <Input
                id="user-temp"
                type="password"
                value={tempPassword}
                onChange={(e) => setTempPassword(e.target.value)}
                autoComplete="new-password"
              />
              <p className="text-xs text-muted-foreground">Leave empty to have the hub generate one. {passwordPolicy}</p>
            </div>
            {create.isError && (
              <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                {errorMessage(create.error)}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={create.isPending}>
                {create.isPending && <Spinner />} Create
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
