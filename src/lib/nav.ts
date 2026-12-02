// The sidebar by role and area (doc 10 §2, §13; spec 13 §1.1; UX-1). Each
// link names the feature it needs; a section with no visible link is left
// out. The user side (/) is for consuming; the Admin area (/admin) is for
// admins to control the platform.
import type { Role } from "../api/types.ts";
import { can, canIn, type Area, type Feature } from "./roles.ts";

export interface NavItem {
  to: string;
  label: string;
  feature: Feature;
  /** Shown only with this option on. */
  flag?: keyof NavOptions;
}

export interface NavSection {
  /** No title: the main links at the top. */
  title?: string;
  items: NavItem[];
}

export interface NavOptions {
  /** GPU pods (spec 13): Offers and My pods, behind VITE_FEATURE_GPU_PODS. */
  pods: boolean;
}

type Sections = (NavSection & { flag?: keyof NavOptions })[];

const userSections: Sections = [
  {
    title: "GPU pods",
    flag: "pods",
    items: [
      { to: "/offers", label: "Offers", feature: "podOffers" },
      { to: "/pods", label: "My pods", feature: "ownPods" },
      { to: "/billing", label: "Usage & cost", feature: "billing" },
    ],
  },
  {
    title: "Inference",
    items: [
      { to: "/inference", label: "Models", feature: "callInference" },
      { to: "/usage", label: "Usage", feature: "self" },
    ],
  },
  { title: "Settings", items: [{ to: "/settings/tokens", label: "API tokens", feature: "self" }] },
];

const adminSections: Sections = [
  {
    title: "Platform",
    items: [
      { to: "/admin/clusters", label: "Clusters", feature: "viewInfrastructure" },
      { to: "/admin/inference", label: "Inference", feature: "viewInfrastructure" },
      { to: "/admin/pods", label: "All pods", feature: "allPods", flag: "pods" },
      { to: "/admin/events", label: "Events", feature: "auditEvents" },
    ],
  },
  {
    title: "People & billing",
    items: [
      { to: "/admin/users", label: "Users", feature: "manageUsers" },
      { to: "/admin/usage", label: "Inference usage", feature: "allUsage" },
      { to: "/admin/billing/usage", label: "GPU usage & cost", feature: "allBilling", flag: "pods" },
      { to: "/admin/billing", label: "Prices", feature: "managePrices", flag: "pods" },
    ],
  },
];

/** areaOf tells the Admin area (/admin and below) from the user side. */
export function areaOf(pathname: string): Area {
  return pathname === "/admin" || pathname.startsWith("/admin/") ? "admin" : "user";
}

/** navFor returns the sidebar sections a role sees in an area; nothing in the Admin area unless admin. */
export function navFor(role: Role | undefined, opts: NavOptions, area: Area = "user"): NavSection[] {
  if (area === "admin" && !can(role, "adminArea")) {
    return [];
  }
  const out: NavSection[] = [];
  for (const { flag, title, items } of area === "admin" ? adminSections : userSections) {
    if (flag && !opts[flag]) {
      continue;
    }
    const visible = items.filter((i) => canIn(role, i.feature, area) && (!i.flag || opts[i.flag]));
    if (visible.length > 0) {
      out.push({ title, items: visible.map(({ to, label, feature }) => ({ to, label, feature })) });
    }
  }
  return out;
}

/** userHomePath is the user side's start: My pods, else Offers, else Inference. */
export function userHomePath(role: Role | undefined, opts: NavOptions): string {
  if (opts.pods && can(role, "ownPods")) {
    return "/pods";
  }
  if (opts.pods && can(role, "podOffers")) {
    return "/offers";
  }
  return "/inference";
}

/** homePath is where "/" and "Go to start" lead: admins to the Admin area's Clusters, others to the user side. */
export function homePath(role: Role | undefined, opts: NavOptions): string {
  return can(role, "adminArea") ? "/admin/clusters" : userHomePath(role, opts);
}

/** areaSwitch is the header's link to the other side, for admins only. */
export function areaSwitch(role: Role | undefined, area: Area, opts: NavOptions): { to: string; label: string } | undefined {
  if (!can(role, "adminArea")) {
    return undefined;
  }
  return area === "admin" ? { to: userHomePath(role, opts), label: "Back to console" } : { to: "/admin/clusters", label: "Admin" };
}

// Pages that exist on both sides: in the Admin area they show the admin view.
const sharedPrefixes = ["/inference", "/pods", "/usage"];

/** areaPath keeps a link to a shared page in the current area: /inference/x → /admin/inference/x in the Admin area. */
export function areaPath(area: Area, path: string): string {
  if (area !== "admin") {
    return path;
  }
  const shared = sharedPrefixes.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`));
  return shared ? `/admin${path}` : path;
}

/** legacyAdminPath moves an old address (/clusters…, /events…) into the Admin area, keeping the query. */
export function legacyAdminPath(pathname: string, search: string): string {
  return `/admin${pathname}${search}`;
}
