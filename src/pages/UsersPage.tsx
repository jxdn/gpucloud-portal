import { PageHeader } from "@/components/PageHeader";
import { Placeholder } from "@/components/Placeholder";
import { useMe } from "@/hooks/useMe";
import { isAdmin } from "@/lib/roles";

export function UsersPage() {
  const me = useMe();
  const forbidden = me.data !== undefined && !isAdmin(me.data.role);
  return (
    <>
      <PageHeader title="Users" description="Local and directory users and their roles." />
      {forbidden ? (
        <p className="text-sm text-muted-foreground">Only administrators can manage users.</p>
      ) : (
        <Placeholder task="AUTH-10">User table, create local user, change role, disable, reset password.</Placeholder>
      )}
    </>
  );
}
