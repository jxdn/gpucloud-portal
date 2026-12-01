import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { api } from "@/api/client";
import { podLinksPath } from "@/api/paths";
import { useSystemStatus } from "@/api/queries";
import type { CreatePodLinkRequest, Pod, PodLink } from "@/api/types";
import { Spinner } from "@/components/Spinner";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/useMe";
import { isLinksDisabled, linkErrorMessage, openButtons, openPodLink, portLabel, type LinkTab } from "@/lib/podLinks";
import { cn } from "@/lib/utils";

const linksDisabledKey = ["pods", "linksDisabled"] as const;

/**
 * useLinksDisabled is true once the hub answered links_disabled: the fallback
 * for a stale `/system/status` (pods.linksEnabled is the main gate).
 */
export function useLinksDisabled() {
  return useQuery({ queryKey: linksDisabledKey, queryFn: () => false, enabled: false, initialData: false, staleTime: Infinity }).data;
}

/**
 * OpenPodButtons are "Open <port>" buttons for a pod's declared ports (spec
 * 13 §10.2): owner only, enabled while Running. Each click opens a blank tab
 * at once, asks the hub for a one-time link and sends the tab there.
 */
export function OpenPodButtons({ pod, size = "sm", className }: { pod: Pod; size?: "sm" | "xs"; className?: string }) {
  const me = useMe();
  const qc = useQueryClient();
  const disabled = useLinksDisabled();
  const linksEnabled = useSystemStatus().data?.pods?.linksEnabled;
  const [busy, setBusy] = useState<number>();
  const [error, setError] = useState<string>();
  const state = openButtons(pod, me.data?.id, linksEnabled, disabled);
  if (!state.show) {
    return null;
  }

  async function open(port: number) {
    setError(undefined);
    setBusy(port);
    const r = await openPodLink({
      openTab: () => window.open("", "_blank") as LinkTab | null,
      createLink: () => api.post<PodLink>(podLinksPath(pod.id), { port } satisfies CreatePodLinkRequest),
    });
    setBusy(undefined);
    if (!r.ok) {
      if (isLinksDisabled(r.error)) {
        qc.setQueryData(linksDisabledKey, true);
      }
      setError(linkErrorMessage(r.error));
    }
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {(pod.ports ?? []).map((p) => (
        <Button
          key={p.port}
          variant="outline"
          size="sm"
          className={size === "xs" ? "h-7 px-2 text-xs" : undefined}
          disabled={!state.enabled || busy !== undefined}
          title={state.reason ?? `Open port ${p.port} in a new tab`}
          onClick={() => void open(p.port)}
        >
          {busy === p.port ? <Spinner /> : <ExternalLink />} Open {portLabel(p)}
        </Button>
      ))}
      {error && (
        <p role="alert" className="w-full text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
