import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { ChevronDown, KeyRound, LockKeyhole, LogOut } from "lucide-react";
import type { User } from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { useSignOut } from "@/hooks/useSignOut";
import { isLocalUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

function initials(name: string): string {
  return name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

const itemClass =
  "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent disabled:opacity-50";

/**
 * UserMenu is the top bar's user menu (doc 10 §13): display name, role badge,
 * provider, API tokens, Change password (local users only), Sign out.
 */
export function UserMenu({ me }: { me: User }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const { signOut, pending } = useSignOut();
  const name = me.displayName || me.username;

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-sidebar text-xs font-semibold text-sidebar-accent-foreground">
          {initials(name) || "?"}
        </span>
        <span className="max-w-40 truncate font-medium">{name}</span>
        <Badge variant="secondary" className="capitalize">
          {me.role}
        </Badge>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="User menu"
          className="absolute right-0 z-40 mt-2 w-64 rounded-md border bg-card p-1 shadow-lg"
        >
          <div className="border-b px-2 pt-1.5 pb-2.5">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {me.username} · <span className="capitalize">{me.role}</span> · {me.providerId}
            </p>
          </div>
          <div className="pt-1">
            <Link role="menuitem" to="/settings/tokens" onClick={close} className={itemClass}>
              <KeyRound className="size-4 text-muted-foreground" /> API tokens
            </Link>
            {isLocalUser(me) && (
              <Link role="menuitem" to="/change-password" onClick={close} className={itemClass}>
                <LockKeyhole className="size-4 text-muted-foreground" /> Change password
              </Link>
            )}
            <button role="menuitem" type="button" onClick={signOut} disabled={pending} className={itemClass}>
              <LogOut className="size-4 text-muted-foreground" /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
