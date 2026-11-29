import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { X } from "lucide-react";
import { useEvents } from "@/api/queries";
import { EventsCard } from "@/components/events/EventsCard";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { useMe } from "@/hooks/useMe";
import { actorOptions, eventTypeOptions } from "@/lib/events";
import { can } from "@/lib/roles";

/**
 * EventsPage is the global event list with filters by actor and type
 * (doc 10 §14). The filters live in the URL so a filtered view can be shared;
 * the hub matches both exactly and hides admin-only types from other roles.
 */
export function EventsPage() {
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const actor = params.get("actor") ?? "";
  const type = params.get("type") ?? "";
  const [actorDraft, setActorDraft] = useState(actor);
  // Suggest actors from the unfiltered list (it is cached: EventsCard loads
  // the same query when no filter is set).
  const all = useEvents();
  const types = eventTypeOptions(can(me.data?.role, "auditEvents"));
  if (type && !types.includes(type)) {
    types.push(type);
  }

  function apply(next: { actor?: string; type?: string }) {
    const a = (next.actor ?? actor).trim();
    const t = next.type ?? type;
    const q: Record<string, string> = {};
    if (a) {
      q.actor = a;
    }
    if (t) {
      q.type = t;
    }
    setParams(q, { replace: true });
  }

  function submitActor(e: FormEvent) {
    e.preventDefault();
    apply({ actor: actorDraft });
  }

  function clear() {
    setActorDraft("");
    setParams({}, { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Events"
        description="What happened on this hub, newest first (latest 100). Sign-in and other audit events are shown to admins only."
      />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <form onSubmit={submitActor} className="grid gap-1.5">
          <Label htmlFor="events-actor" className="text-xs text-muted-foreground">
            Actor
          </Label>
          <div className="flex gap-2">
            <Input
              id="events-actor"
              list="events-actor-options"
              value={actorDraft}
              onChange={(e) => setActorDraft(e.target.value)}
              onBlur={() => actorDraft.trim() !== actor && apply({ actor: actorDraft })}
              placeholder="e.g. local:admin, system"
              autoComplete="off"
              spellCheck={false}
              className="w-60 font-mono"
            />
            <datalist id="events-actor-options">
              {actorOptions(all.data, actor).map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </div>
        </form>
        <div className="grid gap-1.5">
          <Label htmlFor="events-type" className="text-xs text-muted-foreground">
            Type
          </Label>
          <NativeSelect id="events-type" className="w-64" value={type} onChange={(e) => apply({ type: e.target.value })}>
            <option value="">All types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </NativeSelect>
        </div>
        {(actor || type) && (
          <Button type="button" variant="ghost" size="sm" onClick={clear}>
            <X /> Clear filters
          </Button>
        )}
      </div>
      <EventsCard actor={actor} type={type} />
    </>
  );
}
