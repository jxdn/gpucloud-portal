import { AlertCircle } from "lucide-react";
import { errorMessage } from "@/api/errors";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** ErrorAlert shows a failed request's message (the hub's APIError text). */
export function ErrorAlert({ error, title = "Request failed" }: { error: unknown; title?: string }) {
  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{errorMessage(error)}</AlertDescription>
    </Alert>
  );
}
