import { Link } from "react-router";
import { ShieldOff } from "lucide-react";
import type { Role } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { homePath } from "@/lib/nav";

/** NotAvailablePage is shown instead of a page the signed-in role may not use. */
export function NotAvailablePage({ role }: { role: Role | undefined }) {
  return (
    <Card className="items-center border-dashed py-12 text-center shadow-none">
      <div className="flex max-w-md flex-col items-center gap-2 px-6">
        <ShieldOff className="size-6 text-muted-foreground" />
        <h1 className="font-medium">Not available for your role</h1>
        <p className="text-sm text-muted-foreground">
          {role ? (
            <>
              Your role (<span className="font-medium text-foreground">{role}</span>) can't open this page.
            </>
          ) : (
            "Your account can't open this page."
          )}{" "}
          Ask an administrator if you need access.
        </p>
        <Button asChild variant="outline" className="mt-2">
          <Link to={homePath(role)}>Go to start</Link>
        </Button>
      </div>
    </Card>
  );
}
