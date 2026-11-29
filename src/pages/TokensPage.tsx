import { useState } from "react";
import { KeyRound } from "lucide-react";
import { useRevokeToken, useTokens } from "@/api/authQueries";
import type { APIToken } from "@/api/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorAlert } from "@/components/ErrorAlert";
import { PageHeader } from "@/components/PageHeader";
import { Loading } from "@/components/Spinner";
import { CreateTokenDialog } from "@/components/tokens/CreateTokenDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useMe } from "@/hooks/useMe";
import { useNow } from "@/hooks/useNow";
import { can } from "@/lib/roles";
import { formatRelative, formatTimestamp } from "@/lib/time";
import { formatExpiry, isExpired, tokenClients, tokenDisplay } from "@/lib/tokens";
import { cn } from "@/lib/utils";

/** TokensPage (doc 10 §13): list, create and revoke your own API tokens. */
export function TokensPage() {
  const me = useMe();
  const kubectl = can(me.data?.role, "kubectl");
  const tokens = useTokens();
  const [revoking, setRevoking] = useState<APIToken | null>(null);

  return (
    <>
      <PageHeader
        title="API tokens"
        description={`Personal tokens for ${tokenClients(kubectl)}. A new token is shown once.`}
        actions={<CreateTokenDialog kubectl={kubectl} />}
      />
      {tokens.isPending ? (
        <Loading />
      ) : tokens.isError ? (
        <ErrorAlert error={tokens.error} title="Could not load your tokens" />
      ) : tokens.data.length === 0 ? (
        <Card className="items-center border-dashed py-12 text-center shadow-none">
          <div className="flex flex-col items-center gap-2">
            <KeyRound className="size-6 text-muted-foreground" />
            <p className="font-medium">No API tokens yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              <span className="font-mono">hubctl login</span> creates one for the CLI. Create one here for scripts and
              OpenAI-compatible clients.
            </p>
          </div>
        </Card>
      ) : (
        <TokensTable tokens={tokens.data} onRevoke={setRevoking} />
      )}
      <RevokeTokenDialog token={revoking} onClose={() => setRevoking(null)} />
    </>
  );
}

function TokensTable({ tokens, onRevoke }: { tokens: APIToken[]; onRevoke: (t: APIToken) => void }) {
  const now = useNow();
  return (
    <Card className="py-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Token</TableHead>
            <TableHead>Created</TableHead>
            <TableHead>Expires</TableHead>
            <TableHead>Last used</TableHead>
            <TableHead className="w-0">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tokens.map((t) => {
            const expired = isExpired(t.expiresAt, now);
            return (
              <TableRow key={t.id}>
                <TableCell className="font-medium">{t.name}</TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{tokenDisplay(t.prefix)}</TableCell>
                <TableCell title={formatTimestamp(t.createdAt)}>{formatRelative(t.createdAt, now)}</TableCell>
                <TableCell
                  title={formatTimestamp(t.expiresAt) || "No expiry"}
                  className={cn(expired && "font-medium text-red-700")}
                >
                  {formatExpiry(t.expiresAt, now)}
                </TableCell>
                <TableCell title={formatTimestamp(t.lastUsedAt)}>{formatRelative(t.lastUsedAt, now)}</TableCell>
                <TableCell>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-700 hover:bg-red-50 hover:text-red-800"
                    onClick={() => onRevoke(t)}
                  >
                    Revoke
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

function RevokeTokenDialog({ token, onClose }: { token: APIToken | null; onClose: () => void }) {
  const revoke = useRevokeToken();
  function onOpenChange(open: boolean) {
    if (!open) {
      revoke.reset();
      onClose();
    }
  }
  return (
    <ConfirmDialog
      open={token !== null}
      onOpenChange={onOpenChange}
      title={`Revoke token ${token?.name ?? ""}?`}
      description="Clients using it get 401 from now on. This can't be undone; create a new token if you need one."
      confirmLabel="Revoke"
      destructive
      pending={revoke.isPending}
      error={revoke.error}
      onConfirm={() => token && revoke.mutate(token.id, { onSuccess: () => onOpenChange(false) })}
    />
  );
}
