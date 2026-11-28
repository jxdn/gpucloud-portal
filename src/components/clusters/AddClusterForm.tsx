import { useState, type FormEvent } from "react";
import { errorMessage } from "@/api/errors";
import { Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { nameError } from "@/lib/names";

/** AddClusterForm asks for the cluster name, checked like api.ValidName. */
export function AddClusterForm({
  onSubmit,
  pending,
  serverError,
}: {
  onSubmit: (name: string) => void;
  pending: boolean;
  serverError: unknown;
}) {
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const localError = nameError(name);
  const shownError = touched ? localError : undefined;

  function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!localError) {
      onSubmit(name);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="cluster-name">Name</Label>
        <Input
          id="cluster-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name !== "" && setTouched(true)}
          placeholder="edge-1"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          aria-invalid={shownError ? true : undefined}
          aria-describedby="cluster-name-help"
        />
        <p id="cluster-name-help" className={shownError ? "text-sm text-red-700" : "text-xs text-muted-foreground"}>
          {shownError ?? "Lowercase letters, digits and '-', up to 32 characters. It can't be changed later."}
        </p>
        {serverError !== null && serverError !== undefined && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage(serverError)}
          </p>
        )}
      </div>
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />} Add cluster
        </Button>
      </DialogFooter>
    </form>
  );
}
