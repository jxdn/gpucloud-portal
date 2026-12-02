import { useLocation } from "react-router";
import { gpuPodsEnabled } from "@/flags";
import { useMe } from "@/hooks/useMe";
import { areaOf, areaPath, homePath } from "@/lib/nav";
import { canIn, type Area, type Feature } from "@/lib/roles";

/** useArea is the side of the portal the page is on: "admin" under /admin, else "user" (UX-1). */
export function useArea(): Area {
  return areaOf(useLocation().pathname);
}

/**
 * useCan answers "may the signed-in user use this feature here?": on the
 * user side even an admin gets the consumer view.
 */
export function useCan(): (feature: Feature) => boolean {
  const role = useMe().data?.role;
  const area = useArea();
  return (feature) => canIn(role, feature, area);
}

/** useAreaPath keeps links to pages on both sides (inference, pods, usage) in the current area. */
export function useAreaPath(): (path: string) => string {
  const area = useArea();
  return (path) => areaPath(area, path);
}

/** useHomePath is the signed-in user's start page. */
export function useHomePath(): string {
  return homePath(useMe().data?.role, { pods: gpuPodsEnabled });
}
