import { useState } from "react";
import { useDeleteUser, useResetPassword, useUpdateUser, useUsers } from "@/api/authQueries";
import type { Role, User } from "@/api/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorAlert } from "@/components/ErrorAlert";
import { PageHeader } from "@/components/PageHeader";
import { SecretValue } from "@/components/SecretValue";
import { Loading } from "@/components/Spinner";
import { BillingCodeDialog } from "@/components/users/BillingCodeDialog";
import { CreateUserDialog } from "@/components/users/CreateUserDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { gpuPodsEnabled } from "@/flags";
import { useMe } from "@/hooks/useMe";
import { useNow } from "@/hooks/useNow";
import { isLocalUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { formatRelative, formatTimestamp } from "@/lib/time";
import { roleDescription, roles, roleTitle, userStatus } from "@/lib/users";
import { cn } from "@/lib/utils";

type Action =
  | { kind: "role"; user: User; role: Role }
  | { kind: "disable" | "enable" | "reset" | "delete"; user: User };

/**
 * UsersPage (doc 10 §13, admin): every user, create a local user, change
 * role, disable/enable, reset password (local users), delete. The hub's
 * last-admin guard (409 last_admin) is shown in the confirm dialog.
 */
export function UsersPage() {
  const me = useMe();
  const admin = can(me.data?.role, "manageUsers");
  const users = useUsers(admin);
  const [action, setAction] = useState<Action | null>(null);

  if (!admin) {
    return (
      <>
        <PageHeader title="Users" />
        <p className="text-sm text-muted-foreground">Only administrators can manage users.</p>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Users"
        description="Local and directory users and their roles. Changes take effect at once: the user's sessions end."
        actions={<CreateUserDialog />}
      />
      {users.isPending ? (
        <Loading />
      ) : users.isError ? (
        <ErrorAlert error={users.error} title="Could not load users" />
      ) : (
        <UsersTable users={users.data} meId={me.data?.id} onAction={setAction} />
      )}
      <RoleLegend />
      <UserActionDialog action={action} meId={me.data?.id} onClose={() => setAction(null)} />
    </>
  );
}

const toneClass = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warn: "border-amber-200 bg-amber-50 text-amber-900",
  off: "border-slate-200 bg-slate-100 text-slate-600",
};

function UsersTable({ users, meId, onAction }: { users: User[]; meId?: string; onAction: (a: Action) => void }) {
  const now = useNow();
  return (
    <Card className="py-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>User</TableHead>
            <TableHead>Provider</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Status</TableHead>
            {gpuPodsEnabled && <TableHead>Billing code</TableHead>}
            <TableHead>Last sign-in</TableHead>
            <TableHead className="w-0">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((u) => {
            const local = isLocalUser(u);
            const status = userStatus(u);
            return (
              <TableRow key={u.id}>
                <TableCell>
                  <div className="flex items-center gap-2 font-medium">
                    {u.username}
                    {u.id === meId && <Badge variant="outline">you</Badge>}
                  </div>
                  {(u.displayName || u.email) && (
                    <div className="text-xs text-muted-foreground">
                      {[u.displayName, u.email].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">{u.providerId}</TableCell>
                <TableCell>
                  <NativeSelect
                    aria-label={`Role of ${u.username}`}
                    value={u.role}
                    disabled={!local}
                    title={local ? undefined : "Role comes from directory groups"}
                    onChange={(e) => onAction({ kind: "role", user: u, role: e.target.value })}
                    className="w-32"
                  >
                    {roles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </NativeSelect>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={toneClass[status.tone]}>
                    {status.label}
                  </Badge>
                </TableCell>
                {gpuPodsEnabled && (
                  <TableCell>
                    <BillingCodeDialog user={u} />
                  </TableCell>
                )}
                <TableCell title={formatTimestamp(u.lastLoginAt)}>{formatRelative(u.lastLoginAt, now)}</TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onAction({ kind: u.disabled ? "enable" : "disable", user: u })}
                    >
                      {u.disabled ? "Enable" : "Disable"}
                    </Button>
                    {local && (
                      <Button variant="ghost" size="sm" onClick={() => onAction({ kind: "reset", user: u })}>
                        Reset password
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className={cn("text-red-700 hover:bg-red-50 hover:text-red-800")}
                      onClick={() => onAction({ kind: "delete", user: u })}
                    >
                      Delete
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

function UserActionDialog({ action, meId, onClose }: { action: Action | null; meId?: string; onClose: () => void }) {
  const update = useUpdateUser();
  const reset = useResetPassword();
  const del = useDeleteUser();
  const a = action;
  const mutation = a?.kind === "reset" ? reset : a?.kind === "delete" ? del : update;

  function onOpenChange(open: boolean) {
    if (!open) {
      update.reset();
      reset.reset();
      del.reset();
      onClose();
    }
  }

  if (!a) {
    return null;
  }
  const name = a.user.username;
  const self = a.user.id === meId;
  const done = () => onOpenChange(false);

  let title: string;
  let description: string;
  let confirmLabel: string;
  let destructive = false;
  let run: () => void;
  switch (a.kind) {
    case "role":
      title = `Make ${name} ${a.role === "admin" || a.role === "operator" ? "an" : "a"} ${a.role}?`;
      description = `${roleTitle(a.role)}s can ${roleDescription[a.role] ?? "…"}. ${
        self ? "You will be signed out." : `${name}'s sessions end; their tokens act with the new role.`
      }`;
      confirmLabel = "Change role";
      run = () => update.mutate({ id: a.user.id, req: { role: a.role } }, { onSuccess: done });
      break;
    case "disable":
      title = `Disable ${name}?`;
      description = `${self ? "You" : name} can no longer sign in, all sessions end and API tokens stop working until the account is enabled again.`;
      confirmLabel = "Disable";
      destructive = true;
      run = () => update.mutate({ id: a.user.id, req: { disabled: true } }, { onSuccess: done });
      break;
    case "enable":
      title = `Enable ${name}?`;
      description = `${name} can sign in again, and their API tokens work again.`;
      confirmLabel = "Enable";
      run = () => update.mutate({ id: a.user.id, req: { disabled: false } }, { onSuccess: done });
      break;
    case "reset":
      title = reset.data ? `New temporary password for ${name}` : `Reset ${name}'s password?`;
      description = reset.data
        ? `${name} must choose their own password at the next sign-in.`
        : `The hub generates a temporary password, shown once. ${name} must change it at the next sign-in.`;
      confirmLabel = "Reset password";
      run = () => reset.mutate(a.user.id);
      break;
    case "delete":
      title = `Delete ${name}?`;
      description = `${self ? "Your account" : `${name}'s account`}, sessions and API tokens are deleted. Events are kept. This can't be undone.`;
      confirmLabel = "Delete";
      destructive = true;
      run = () => del.mutate(a.user.id, { onSuccess: done });
      break;
  }

  return (
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      destructive={destructive}
      pending={mutation.isPending}
      error={mutation.error}
      onConfirm={run}
      result={
        a.kind === "reset" && reset.data ? (
          <SecretValue
            value={reset.data.temporaryPassword}
            label="Temporary password"
            warning="Copy it now: you won't see it again. Give it to the user over a safe channel."
          />
        ) : undefined
      }
    />
  );
}

/**
 * RoleLegend explains the roles in one line each (doc 10 §2). They are not a
 * ladder: a user sees less than a viewer but will run GPU pods (spec 13).
 */
function RoleLegend() {
  return (
    <section aria-labelledby="roles-heading" className="mt-6 rounded-lg border bg-card px-5 py-4">
      <h2 id="roles-heading" className="text-sm font-semibold">
        Roles
      </h2>
      <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
        {roles.map((r) => (
          <div key={r} className="contents">
            <dt className="font-medium">{roleTitle(r)}</dt>
            <dd className="text-muted-foreground">Can {roleDescription[r]}.</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
