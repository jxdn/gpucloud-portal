import { RefreshCw } from "lucide-react";
import { isRouteErrorResponse, useRouteError } from "react-router";
import { Button } from "@/components/ui/button";
import { isChunkLoadError } from "@/lib/chunks";
import { cn } from "@/lib/utils";

/**
 * RouteError is the router's error element: something threw while rendering,
 * or a lazily loaded page could not be fetched. The latter almost always means
 * the portal was redeployed since this tab opened, so it offers a reload.
 * `fullScreen` is false inside the signed-in shell, which stays visible.
 */
export function RouteError({ fullScreen = true }: { fullScreen?: boolean }) {
  const error = useRouteError();
  const frame = cn("flex items-center justify-center px-4", fullScreen ? "min-h-screen" : "py-16");

  if (isChunkLoadError(error)) {
    return (
      <div className={frame}>
        <div className="max-w-md text-center">
          <h1 className="text-lg font-semibold">A new version is available</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The portal was updated after this page was opened. Reload to get the latest version.
          </p>
          <Button className="mt-4" onClick={() => window.location.reload()}>
            <RefreshCw /> Reload
          </Button>
        </div>
      </div>
    );
  }

  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : "Unknown error";
  return (
    <div className={frame}>
      <div className="max-w-md text-center">
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="mt-2 font-mono text-sm text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}
