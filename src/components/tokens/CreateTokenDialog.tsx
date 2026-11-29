import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { useCreateToken } from "@/api/authQueries";
import { errorMessage } from "@/api/errors";
import { MaxTokenNameLen } from "@/api/types";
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
import { expiryOptions, formatExpiry, tokenClients, tokenNameError } from "@/lib/tokens";

/**
 * CreateTokenDialog creates a personal API token and shows its secret once.
 * The secret stays in the mutation result only; closing the dialog resets it.
 */
export function CreateTokenDialog({ kubectl }: { kubectl: boolean }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [expiresIn, setExpiresIn] = useState("");
  const [touched, setTouched] = useState(false);
  const create = useCreateToken();
  const nameErr = tokenNameError(name);
  const created = create.data;

  function onOpenChange(next: boolean) {
    if (create.isPending) {
      return;
    }
    setOpen(next);
    if (!next) {
      setName("");
      setExpiresIn("");
      setTouched(false);
      create.reset();
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (nameErr || create.isPending) {
      return;
    }
    create.mutate({ name: name.trim(), expiresIn: expiresIn || undefined });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> Create token
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{created ? `Token ${created.token.name} created` : "Create API token"}</DialogTitle>
          <DialogDescription>
            {created
              ? `Expires ${formatExpiry(created.token.expiresAt)}. It acts with your role, whatever that is when it is used.`
              : `For ${tokenClients(kubectl)}. It acts with your role.`}
          </DialogDescription>
        </DialogHeader>
        {created ? (
          <>
            <SecretValue
              value={created.secret}
              label="Your new token"
              warning="Copy it now: you won't see it again. Anyone with it can act as you; store it like a password."
            />
            <p className="text-xs text-muted-foreground">
              Use it as <span className="font-mono">Authorization: Bearer …</span>, as the OpenAI SDK's{" "}
              <span className="font-mono">api_key</span>, or export it as <span className="font-mono">HUB_TOKEN</span>{" "}
              for the examples on the inference pages.
            </p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} className="grid gap-4" noValidate>
            <div className="grid gap-2">
              <Label htmlFor="token-name">Name</Label>
              <Input
                id="token-name"
                value={name}
                maxLength={MaxTokenNameLen}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setTouched(true)}
                placeholder="laptop-hubctl"
                autoComplete="off"
                spellCheck={false}
                autoFocus
                aria-invalid={touched && nameErr ? true : undefined}
              />
              {touched && nameErr ? (
                <p className="text-xs text-red-700">{nameErr}</p>
              ) : (
                <p className="text-xs text-muted-foreground">Unique among your tokens, so you can tell them apart.</p>
              )}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="token-expiry">Expires</Label>
              <NativeSelect id="token-expiry" value={expiresIn} onChange={(e) => setExpiresIn(e.target.value)}>
                {expiryOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </NativeSelect>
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
