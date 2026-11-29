// The sidebar by role (doc 10 §2, §13; spec 13 §1.1). Each link names the
// feature it needs; a section with no visible link is left out.
import type { Role } from "../api/types.ts";
import { can, type Feature } from "./roles.ts";

export interface NavItem {
  to: string;
  label: string;
  feature: Feature;
}

export interface NavSection {
  /** No title: the main links at the top. */
  title?: string;
  items: NavItem[];
}

export interface NavOptions {
  /** GPU pods (spec 13): the Offers and My pods placeholders, off until P1-5. */
  pods: boolean;
}

const sections: (NavSection & { flag?: keyof NavOptions })[] = [
  {
    items: [
      { to: "/clusters", label: "Clusters", feature: "viewInfrastructure" },
      { to: "/inference", label: "Inference", feature: "callInference" },
      { to: "/usage", label: "Usage", feature: "self" },
      { to: "/events", label: "Events", feature: "viewInfrastructure" },
    ],
  },
  {
    title: "GPU pods",
    flag: "pods",
    items: [
      { to: "/offers", label: "Offers", feature: "podOffers" },
      { to: "/pods", label: "My pods", feature: "ownPods" },
    ],
  },
  { title: "Settings", items: [{ to: "/settings/tokens", label: "API tokens", feature: "self" }] },
  { title: "Admin", items: [{ to: "/admin/users", label: "Users", feature: "manageUsers" }] },
];

/** navFor returns the sidebar sections a role sees. */
export function navFor(role: Role | undefined, opts: NavOptions): NavSection[] {
  const out: NavSection[] = [];
  for (const { flag, title, items } of sections) {
    if (flag && !opts[flag]) {
      continue;
    }
    const visible = items.filter((i) => can(role, i.feature));
    if (visible.length > 0) {
      out.push({ title, items: visible });
    }
  }
  return out;
}

/** homePath is where "/" and "Go to start" lead: Clusters, or Inference for a role that sees no clusters. */
export function homePath(role: Role | undefined): string {
  return can(role, "viewInfrastructure") ? "/clusters" : "/inference";
}
