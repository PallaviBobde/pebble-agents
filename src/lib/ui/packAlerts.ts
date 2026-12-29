import type { Gap, Routine } from "@/types/domain";
import type { MemoryNote } from "@/stores/memory";

export interface PackAlert {
  label: string;
  section: "schedules" | "knowledge";
}

/** What in a pack is waiting for the user: schedules that failed or were missed, and memories to review. */
export function packAlerts(gap: Gap, routines: Routine[], notes: MemoryNote[]): PackAlert[] {
  const ids = new Set(gap.agents.map((a) => a.id));
  const late = routines.filter((r) => ids.has(r.agentId) && r.enabled && (r.lastFailure || r.missedAt)).length;
  const review = notes.filter(
    (n) => n.status === "pending" && (n.agentId ? ids.has(n.agentId) : n.gapId === gap.id),
  ).length;
  const alerts: PackAlert[] = [];
  if (late) alerts.push({ label: `${late} schedule${late === 1 ? " needs" : "s need"} a look`, section: "schedules" });
  if (review)
    alerts.push({ label: `${review} ${review === 1 ? "memory" : "memories"} to review`, section: "knowledge" });
  return alerts;
}
