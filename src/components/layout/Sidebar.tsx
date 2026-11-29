import type { ComponentType } from "react";
import { NavLink } from "react-router";
import { Activity, Boxes, ChartColumn, Cpu, KeyRound, Server, Users } from "lucide-react";
import type { Role } from "@/api/types";
import { isAdmin } from "@/lib/roles";
import { cn } from "@/lib/utils";

type NavItem = { to: string; label: string; icon: ComponentType<{ className?: string }> };

const mainNav: NavItem[] = [
  { to: "/clusters", label: "Clusters", icon: Server },
  { to: "/inference", label: "Inference", icon: Boxes },
  { to: "/usage", label: "Usage", icon: ChartColumn },
  { to: "/events", label: "Events", icon: Activity },
];

const settingsNav: NavItem[] = [{ to: "/settings/tokens", label: "API tokens", icon: KeyRound }];

const adminNav: NavItem[] = [{ to: "/admin/users", label: "Users", icon: Users }];

function NavItems({ items }: { items: NavItem[] }) {
  return (
    <ul className="space-y-0.5">
      {items.map(({ to, label, icon: Icon }) => (
        <li key={to}>
          <NavLink
            to={to}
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
      ))}
    </ul>
  );
}

function Section({ title, items }: { title: string; items: NavItem[] }) {
  return (
    <div>
      <p className="px-3 pb-2 text-xs font-semibold tracking-wider text-sidebar-muted uppercase">{title}</p>
      <NavItems items={items} />
    </div>
  );
}

export function Sidebar({ role }: { role: Role | undefined }) {
  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 items-center gap-2.5 border-b border-sidebar-border px-4">
        <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Cpu className="size-4" />
        </span>
        <span className="text-sm font-semibold text-sidebar-accent-foreground">NUS-IT GPU Cloud</span>
      </div>
      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        <NavItems items={mainNav} />
        <Section title="Settings" items={settingsNav} />
        {/* Hidden for non-admins (doc 10 §13); the hub still enforces admin-only routes. */}
        {isAdmin(role) && <Section title="Admin" items={adminNav} />}
      </nav>
    </aside>
  );
}
