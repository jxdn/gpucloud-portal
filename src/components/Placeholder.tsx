import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

/** Placeholder marks a page section that a later task fills in. */
export function Placeholder({ task, children }: { task: string; children: ReactNode }) {
  return (
    <Card className="border-dashed shadow-none">
      <CardContent className="py-10 text-center">
        <p className="text-sm text-muted-foreground">{children}</p>
        <p className="mt-2 font-mono text-xs text-muted-foreground">Arrives in {task}</p>
      </CardContent>
    </Card>
  );
}
