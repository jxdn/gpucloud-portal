import { useState } from "react";
import { Code2, KeyRound, Plug, Trash2 } from "lucide-react";
import { APIError } from "@/api/client";
import { useDeleteExternal, useExternalEndpoints } from "@/api/externalQueries";
import { useSystemStatus } from "@/api/queries";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CopyButton } from "@/components/CopyButton";
import { ErrorAlert } from "@/components/ErrorAlert";
import { Loading } from "@/components/Spinner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteWarning, healthBadge, isFullExternal, meteringNotice, type AnyExternal } from "@/lib/external";
import { useNow } from "@/hooks/useNow";
import { formatRelative, formatTimestamp } from "@/lib/time";
import { AddExternalDialog } from "./AddExternalDialog";
import { ApiExamples } from "./ApiExamples";

function codeOf(err: unknown): string | undefined {
  return err instanceof APIError ? err.code : undefined;
}

/**
 * ExternalList shows external endpoints (spec 12 §8) to every role that may
 * call inference; admins (`canManage`) also see the upstream URL and key
 * state, and add and delete. Calls to these endpoints need the LiteLLM
 * add-on; the list itself works either way.
 */
export function ExternalList({ canManage }: { canManage: boolean }) {
  const list = useExternalEndpoints();
  const status = useSystemStatus();
  const del = useDeleteExternal();
  const [deleting, setDeleting] = useState<AnyExternal | null>(null);
  const [howTo, setHowTo] = useState<AnyExternal | null>(null);
  const notice = meteringNotice(status.data?.litellm, [codeOf(list.error), codeOf(del.error)]);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          OpenAI-compatible servers outside the platform's clusters. Call them through the hub with your hub token, like any endpoint.
        </p>
        {canManage && <AddExternalDialog />}
      </div>
      {notice && (
        <Alert variant="warning">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
      {list.isPending ? (
        <Loading />
      ) : !list.data ? (
        <ErrorAlert error={list.error} title="Could not load external endpoints" />
      ) : (
        <>
          {list.isError && <ErrorAlert error={list.error} title="Could not refresh external endpoints" />}
          {list.data.length === 0 ? (
            <Card className="items-center border-dashed py-12 text-center shadow-none">
              <Plug className="size-8 text-muted-foreground" />
              <div>
                <p className="font-medium">No external endpoints</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {canManage ? "Add an OpenAI-compatible server, such as a vLLM on your network." : "An admin adds them. They will show up here."}
                </p>
              </div>
            </Card>
          ) : (
            <Card className="py-0">
              <ExternalTable endpoints={list.data} canManage={canManage} onDelete={setDeleting} onHowTo={setHowTo} />
            </Card>
          )}
        </>
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => {
          if (!o) {
            setDeleting(null);
            del.reset();
          }
        }}
        title="Delete external endpoint"
        description={deleting ? deleteWarning(deleting) : ""}
        confirmLabel="Delete"
        destructive
        pending={del.isPending}
        error={del.error}
        onConfirm={() => deleting && del.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
      <Dialog open={howTo !== null} onOpenChange={(o) => !o && setHowTo(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>How to call {howTo ? howTo.displayName || howTo.name : ""}</DialogTitle>
            <DialogDescription>
              Send the upstream model ID <code className="font-mono text-xs">{howTo?.model}</code> as the model. Only chat/completions,
              completions, embeddings and models are served.
            </DialogDescription>
          </DialogHeader>
          {notice && <p className="text-sm text-amber-800">{notice}</p>}
          {howTo && <ApiExamples baseUrl={howTo.url} model={howTo.model} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ExternalTable({
  endpoints,
  canManage,
  onDelete,
  onHowTo,
}: {
  endpoints: AnyExternal[];
  canManage: boolean;
  onDelete: (e: AnyExternal) => void;
  onHowTo: (e: AnyExternal) => void;
}) {
  const full = canManage && endpoints.every(isFullExternal);
  const now = useNow();
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Name</TableHead>
          <TableHead>Model</TableHead>
          <TableHead>Health</TableHead>
          {full && <TableHead>Upstream</TableHead>}
          <TableHead>Client URL</TableHead>
          {full && <TableHead>Created</TableHead>}
          <TableHead className="text-right">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {endpoints.map((e) => {
          const badge = healthBadge(e.health);
          const fe = isFullExternal(e) ? e : undefined;
          const tip = [fe?.healthMessage, fe?.checkedAt && `Checked ${formatTimestamp(fe.checkedAt)}`].filter(Boolean).join(" · ");
          return (
            <TableRow key={e.id}>
              <TableCell>
                <div className="font-medium">{e.displayName || e.name}</div>
                {e.displayName && <div className="font-mono text-xs text-muted-foreground">{e.name}</div>}
              </TableCell>
              <TableCell className="max-w-40 truncate font-mono text-xs" title={e.model}>
                {e.model}
              </TableCell>
              <TableCell>
                <Badge variant={badge.variant} className={badge.className} title={tip || undefined}>
                  {badge.label}
                </Badge>
                {fe?.checkedAt && (
                  <div className="mt-0.5 text-xs text-muted-foreground" title={formatTimestamp(fe.checkedAt)}>
                    {formatRelative(fe.checkedAt, now)}
                  </div>
                )}
                {fe?.healthMessage && <div className="max-w-36 truncate text-xs text-red-700" title={fe.healthMessage}>{fe.healthMessage}</div>}
              </TableCell>
              {full && fe && (
                <TableCell>
                  <div className="max-w-44 truncate font-mono text-xs" title={fe.upstreamURL}>
                    {fe.upstreamURL}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <KeyRound className="size-3" /> {fe.hasAPIKey ? "Key set" : "No key"}
                  </div>
                </TableCell>
              )}
              <TableCell>
                <div className="flex items-center gap-1">
                  <code className="max-w-40 truncate font-mono text-xs" title={e.url}>
                    {e.url}
                  </code>
                  <CopyButton value={e.url} className="h-6 px-2 text-xs" />
                </div>
              </TableCell>
              {full && fe && (
                <TableCell className="text-xs text-muted-foreground" title={formatTimestamp(fe.createdAt)}>
                  {formatRelative(fe.createdAt, now)}
                </TableCell>
              )}
              <TableCell className="text-right whitespace-nowrap">
                <Button variant="ghost" size="sm" className="h-7 px-2" aria-label={`How to call ${e.name}`} title="How to call" onClick={() => onHowTo(e)}>
                  <Code2 />
                </Button>
                {canManage && (
                  <Button variant="ghost" size="sm" className="h-7 px-2 text-red-700" aria-label={`Delete ${e.name}`} onClick={() => onDelete(e)}>
                    <Trash2 />
                  </Button>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
