import { useSearchParams } from "react-router";
import { Cpu } from "lucide-react";
import { safeNext } from "@/api/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** LoginPage is a placeholder; the sign-in form arrives in AUTH-10 (doc 10 §13). */
export function LoginPage() {
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-sidebar text-sidebar-accent-foreground">
            <Cpu className="size-5" />
          </span>
          <CardTitle className="text-lg">Sign in to NUS-IT GPU Cloud</CardTitle>
          <CardDescription>The sign-in form arrives in AUTH-10.</CardDescription>
        </CardHeader>
        <CardContent className="text-center text-xs text-muted-foreground">
          After signing in you will return to <span className="font-mono text-foreground">{next}</span>
        </CardContent>
      </Card>
    </div>
  );
}
