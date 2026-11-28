import { isRouteErrorResponse, useRouteError } from "react-router";

/** RouteError is the router's error element: something threw while rendering. */
export function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : "Unknown error";
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="mt-2 font-mono text-sm text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}
