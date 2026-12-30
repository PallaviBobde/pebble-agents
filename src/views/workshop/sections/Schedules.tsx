import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/Icon";
import RoutineDialog from "@/components/RoutineDialog";
import { RoutineList } from "@/components/RoutineList";
import { Button, Card, EmptyState } from "@/components/ui";
import { isRestricted } from "@/lib/security/agentPermissions";
import { useRoutines } from "@/stores/routines";
import type { Gap } from "@/types/domain";

/** What this pack does on its own, and when. */
export function SchedulesSection({ gap }: { gap: Gap }) {
  const all = useRoutines((s) => s.routines);
  const routines = all.filter((r) => gap.agents.some((a) => a.id === r.agentId));
  const [adding, setAdding] = useState(false);
  const canAdd = gap.agents.some((a) => !isRestricted(a));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-ink-2">
          Recurring work for {gap.name}. Schedules run while Pebble Agents is open.
        </p>
        <Button variant="primary" icon="plus" onClick={() => setAdding(true)} disabled={!canAdd}>
          New routine
        </Button>
      </div>
      {routines.length ? (
        <RoutineList routines={routines} gapId={gap.id} />
      ) : (
        <Card className="p-0">
          <EmptyState
            icon="clock"
            title="No routines"
            body={
              canAdd
                ? "Get a morning briefing, a weekly plan, or a regular check-in."
                : "Add an agent that can work on its own first."
            }
          />
        </Card>
      )}
      {routines.some((r) => r.lastRunAt) && (
        <Link
          to={`/gaps/${gap.id}?section=activity`}
          className="inline-flex items-center gap-1.5 text-sm text-brand hover:underline"
        >
          View routine results <Icon name="chevron" size={14} />
        </Link>
      )}
      {adding && <RoutineDialog gapId={gap.id} onClose={() => setAdding(false)} />}
    </>
  );
}
