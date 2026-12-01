import { useState, type FormEvent } from "react";
import { Pencil } from "lucide-react";
import { useUpdateUser } from "@/api/authQueries";
import { errorMessage } from "@/api/errors";
import { MaxBillingCodeLen, type User } from "@/api/types";
import { Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { billingCodeError } from "@/lib/billing";

/**
 * BillingCodeDialog sets a user's billing code (spec 13 §10.1), e.g. a
 * cost centre or grant, shown on statements. Empty clears it.
 */
export function BillingCodeDialog({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState(user.billingCode ?? "");
  const update = useUpdateUser();
  const local = billingCodeError(code, MaxBillingCodeLen);

  function onOpenChange(next: boolean) {
    if (update.isPending) {
      return;
    }
    setOpen(next);
    if (next) {
      setCode(user.billingCode ?? "");
    } else {
      update.reset();
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!local) {
      update.mutate({ id: user.id, req: { billingCode: code.trim() } }, { onSuccess: () => setOpen(false) });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 px-2 font-mono text-xs" aria-label={`Billing code of ${user.username}`}>
          {user.billingCode || <span className="font-sans text-muted-foreground">Set</span>}
          <Pencil className="size-3" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Billing code for {user.username}</DialogTitle>
          <DialogDescription>A cost centre or grant shown on statements and in the CSV export. Leave it empty to clear it.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="billing-code">Billing code</Label>
            <Input id="billing-code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} maxLength={MaxBillingCodeLen + 10} aria-invalid={!!local} autoFocus />
            {(local || update.isError) && (
              <p role="alert" className="text-sm text-red-700">
                {local ?? errorMessage(update.error)}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={update.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={!!local || update.isPending}>
              {update.isPending && <Spinner />} Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
