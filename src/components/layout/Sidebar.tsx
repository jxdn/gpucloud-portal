import type { ComponentType } from "react";
import { NavLink } from "react-router";
import { Activity, Boxes, ChartColumn, Container, Cpu, Gpu, KeyRound, Receipt, Server, Tags, Users } from "lucide-react";
import type { Role } from "@/api/types";
import { gpuPodsEnabled } from "@/flags";
import { navFor, type NavItem } from "@/lib/nav";
import type { Area } from "@/lib/roles";
import { cn } from "@/lib/utils";

type Icon = ComponentType<{ className?: string }>;

const icons: Record<string, Icon> = {
  "/inference": Boxes,
  "/usage": ChartColumn,
  "/offers": Gpu,
  "/pods": Container,
  "/billing": Receipt,
  "/settings/tokens": KeyRound,
  "/admin/clusters": Server,
  "/admin/inference": Boxes,
  "/admin/pods": Container,
  "/admin/events": Activity,
  "/admin/users": Users,
  "/admin/usage": ChartColumn,
  "/admin/billing/usage": Receipt,
  "/admin/billing": Tags,
};

function NavItems({ items }: { items: NavItem[] }) {
  return (
    <ul className="space-y-0.5">
      {items.map(({ to, label }) => {
        const Icon = icons[to] ?? Boxes;
        return (
        <li key={to}>
          <NavLink
            to={to}
            // /admin/billing is not active on /admin/billing/usage, its sibling.
            end={items.some((o) => o.to.startsWith(`${to}/`))}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              )
            }
          >
            <Icon className="size-4" />
            {label}
          </NavLink>
        </li>
        );
      })}
    </ul>
  );
}

function Section({ title, items }: { title?: string; items: NavItem[] }) {
  if (!title) {
    return <NavItems items={items} />;
  }
  return (
    <div>
      <p className="px-3 pb-2 text-xs font-semibold tracking-wider text-sidebar-muted uppercase">{title}</p>
      <NavItems items={items} />
    </div>
  );
}

export function Sidebar({ role, area }: { role: Role | undefined; area: Area }) {
  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 items-center gap-2.5 border-b border-sidebar-border px-4">
        <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Cpu className="size-4" />
        </span>
        <span className="text-sm font-semibold text-sidebar-accent-foreground">NUS-IT GPU Cloud</span>
        {area === "admin" && <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-amber-950 uppercase">Admin</span>}
      </div>
      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {/* By role and area (doc 10 §2, §13; UX-1); the hub still enforces every route. */}
        {navFor(role, { pods: gpuPodsEnabled }, area).map((s) => (
          <Section key={s.title ?? "main"} title={s.title} items={s.items} />
        ))}
      </nav>
    </aside>
  );
}
