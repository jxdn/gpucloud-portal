import { Download } from "lucide-react";
import { caDownloadPath } from "@/api/paths";
import { useSystemCA } from "@/api/queries";
import { errorMessage } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { caCheckCommands, caFileName } from "@/lib/clusters";

/**
 * CATrustSteps is shown when the hub uses a private CA (doc 11 §2.5): download
 * the CA next to where the install command runs, and check its fingerprint.
 */
export function CATrustSteps() {
  const ca = useSystemCA(true);
  return (
    <div className="grid gap-3">
      <p className="text-sm">
        This hub uses a private certificate authority. Download it as{" "}
        <code className="font-mono text-xs">{caFileName}</code> into the directory where you will run the install
        command, then check that its SHA-256 matches:
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="outline" size="sm">
          <a href={caDownloadPath} download={caFileName}>
            <Download /> Download CA
          </a>
        </Button>
        <span className="text-xs text-muted-foreground">
          <code className="font-mono">{caCheckCommands.linux}</code> (Linux) or{" "}
          <code className="font-mono">{caCheckCommands.macos}</code> (macOS)
        </span>
      </div>
      <div className="rounded-md border bg-muted/50 px-3 py-2">
        <p className="text-xs font-medium text-muted-foreground">SHA-256 of {caFileName}</p>
        {ca.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : ca.isError ? (
          <p className="text-sm text-red-700">{errorMessage(ca.error)}</p>
        ) : (
          <p className="font-mono text-xs break-all">{ca.data.sha256}</p>
        )}
      </div>
    </div>
  );
}

