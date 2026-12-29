import { useState } from "react";
import clsx from "clsx";
import { Link } from "react-router-dom";
import { Icon } from "@/components/Icon";
import RoutineDialog from "@/components/RoutineDialog";
import { Badge, Button, Card } from "@/components/ui";
import { useDialog } from "@/hooks/useDialog";
import { describeSchedule } from "@/lib/routines/describe";
import { runRoutineNow } from "@/lib/routines/scheduler";
import { relativeTime } from "@/lib/shared/format";
import { recoveryMessage } from "@/lib/shared/runError";
import { useGaps } from "@/stores/gaps";
import { useRoutines } from "@/stores/routines";
import type { Routine } from "@/types/domain";

const upcoming = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** Routines to pause, run, edit or delete. Without `gapId`, editing can move one to any pack. */
export function RoutineList({ routines, gapId }: { routines: Routine[]; gapId?: string }) {
  const { confirm } = useDialog();
  const { remove, toggle } = useRoutines.getState();
  const running = useRoutines((s) => s.running);
  const agents = useGaps((s) => s.gaps).flatMap((g) => g.agents);
  const [editing, setEditing] = useState<Routine>();
  return (
    <Card className="p-0">
      <ul className="divide-y divide-border">
        {routines.map((r) => {
          const assistant = agents.find((agent) => agent.id === r.agentId);
          const inProgress = !!running[r.id];
          return (
            <li
              key={r.id}
              className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2/50"
            >
              <button
                role="switch"
                aria-checked={r.enabled}
                onClick={() => toggle(r.id)}
                className={clsx(
                  "relative h-5 w-9 shrink-0 rounded-full border transition-colors",
                  r.enabled ? "border-brand bg-brand" : "border-border-strong bg-surface-3",
                )}
                aria-label={r.enabled ? "Pause routine" : "Resume routine"}
              >
                <span
                  className={clsx(
                    "absolute left-0 top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-transform",
                    r.enabled ? "translate-x-[18px]" : "translate-x-0.5",
                  )}
                />
              </button>
              <div className="min-w-0 flex-1 basis-40">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[13px] font-medium">{r.name}</span>
                  {(!r.enabled || assistant?.status === "paused") && <Badge>Paused</Badge>}
                </div>
                <div className="truncate text-xs text-ink-3">
                  {assistant?.name ?? r.agentName} · {describeSchedule(r.cron)}
                  {" · "}
                  {r.lastRunAt ? `last ${relativeTime(r.lastRunAt)}` : "never ran"}
                  {r.enabled && assistant?.status === "active" && r.nextRunAt
                    ? ` · next ${upcoming.format(r.nextRunAt)}`
                    : ""}
                </div>
                {!assistant ? (
                  <p className="mt-1 text-xs text-warn">Choose a new assistant to run this routine.</p>
                ) : inProgress ? (
                  <p role="status" className="mt-1 text-xs text-ink-2">
                    Running now…
                  </p>
                ) : r.lastFailure ? (
                  <div className="mt-1 text-xs text-warn">
                    <p>{recoveryMessage(r.lastFailure)}</p>
                    {r.lastFailure === "auth" && (
                      <Link to="/settings" className="underline">
                        Open connection settings
                      </Link>
                    )}
                  </div>
                ) : r.missedAt && r.enabled ? (
                  <p className="mt-1 text-xs text-warn">A scheduled time passed. Run it now if you still need it.</p>
                ) : assistant.status === "paused" && r.enabled ? (
                  <Link
                    to={`/agents/${assistant.id}?tab=config`}
                    className="mt-1 inline-block text-xs text-brand hover:underline"
                  >
                    Resume this assistant to run on schedule
                  </Link>
                ) : null}
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <Button icon="play" disabled={inProgress || !assistant} onClick={() => void runRoutineNow(r.id)}>
                  {inProgress ? "Running…" : r.lastFailure ? "Try again" : "Run now"}
                </Button>
                <button
                  className="btn-ghost h-7 px-1.5 text-ink-3 hover:text-ink"
                  onClick={() => setEditing(r)}
                  aria-label="Edit routine"
                >
                  <Icon name="edit" size={14} />
                </button>
                <button
                  className="btn-ghost h-7 px-1.5 text-ink-3 hover:text-danger"
                  onClick={async () => {
                    if (
                      await confirm({
                        title: `Delete routine "${r.name}"?`,
                        body: "The schedule stops running immediately.",
                      })
                    )
                      remove(r.id);
                  }}
                  aria-label="Delete routine"
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {editing && <RoutineDialog routine={editing} gapId={gapId} onClose={() => setEditing(undefined)} />}
    </Card>
  );
}
