import { AlertTriangle, Gauge } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import type { MeteringState } from "@/lib/usage";

/**
 * MeteringOff replaces the usage views when the hub runs without the LiteLLM
 * add-on (spec 12 §5): there is nothing to count.
 */
export function MeteringOff() {
  return (
    <Card className="items-center border-dashed py-12 text-center shadow-none">
      <div className="flex max-w-md flex-col items-center gap-2 px-6">
        <Gauge className="size-6 text-muted-foreground" />
        <p className="font-medium">Usage metering is not enabled</p>
        <p className="text-sm text-muted-foreground">
          Token counts come from the LiteLLM add-on. The installer turns it on by default; this hub was installed
          without it (<code className="font-mono text-xs">install.sh --no-litellm</code>). An admin can rerun the
          installer with the add-on to start counting.
        </p>
      </div>
    </Card>
  );
}

/** MeteringWarning is shown above the usage views while the add-on is on but unhealthy. */
export function MeteringWarning({ state, message }: { state: MeteringState; message?: string }) {
  if (state !== "unhealthy") {
    return null;
  }
  return (
    <Alert variant="warning">
      <AlertTriangle />
      <AlertTitle>Usage metering is not working</AlertTitle>
      <AlertDescription>
        <p>
          The hub can't reach its LiteLLM add-on, so metered inference calls fail and new usage is not counted.
          The numbers below may be out of date.
        </p>
        {message && <p className="font-mono text-xs break-all">{message}</p>}
      </AlertDescription>
    </Alert>
  );
}
