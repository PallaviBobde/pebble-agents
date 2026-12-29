import { useMemo, useState } from "react";
import clsx from "clsx";
import { Button, Card, Badge, EmptyState, Modal, Pills, StatusDot } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { useRuns } from "@/stores/runs";
import { fmtUsd, fmtTokens, relativeTime, fmtDuration } from "@/lib/shared/format";
import { groupRuns, type PackEntry } from "@/lib/ui/runGroups";
import { Insights } from "./Insights";
import { useDialog } from "@/hooks/useDialog";
import type { Gap, Run } from "@/types/domain";

/** "channel" runs came in from a paired phone, so say that. */
const TRIGGER_LABEL: Record<string, string> = { channel: "phone" };
const DOT: Partial<Record<Run["status"], string>> = { success: "live", error: "error", running: "ready" };
const TONE: Partial<Record<Run["status"], "success" | "danger">> = { success: "success", error: "danger" };

const COLS = "activity-grid grid items-center gap-x-4 px-4 sm:px-5";

const VIEWS = [
  { id: "runs", label: "Runs" },
  { id: "insights", label: "Insights" },
] as const;

/**
 * Everything this pack did, one row per thing you asked: an agent on its own is
 * a row; a message to the pack is one row that opens onto each agent it ran.
 */
export function ActivitySection({ gap }: { gap: Gap }) {
  const { confirm } = useDialog();
  const all = useRuns((s) => s.runs);
  const runs = useMemo(() => all.filter((r) => r.gapId === gap.id), [all, gap.id]);
  const [view, setView] = useState<(typeof VIEWS)[number]["id"]>("runs");
  const entries = groupRuns(runs);
  if (!runs.length)
    return (
      <Card className="p-0">
        <EmptyState
          icon="activity"
          title="No runs yet"
          body="What this pack does will appear here after your first chat."
        />
      </Card>
    );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Pills label="Show" options={VIEWS} value={view} onChange={setView} />
        <Button
          variant="ghost"
          icon="trash"
          onClick={async () => {
            if (
              await confirm({
                title: `Clear ${gap.name}’s activity?`,
                body: "Token and cost accounting for this pack’s past runs is deleted. Other packs keep theirs.",
                confirmLabel: "Clear",
              })
            )
              useRuns.getState().clearPack(gap.id);
          }}
        >
          Clear
        </Button>
      </div>
      {view === "insights" ? (
        <Insights runs={runs} />
      ) : (
        <Card className="activity-list overflow-hidden p-0">
          <div
            className={clsx(
              COLS,
              "activity-columns h-9 border-b border-border bg-surface-2/40 text-[11px] font-medium text-ink-3",
            )}
          >
            <span className="w-2" />
            <span>Who</span>
            <span className="text-right">Duration</span>
            <span className="text-right">Tokens</span>
            <span className="text-right">Cost</span>
            <span className="text-right">Status</span>
          </div>
          <ul className="divide-y divide-border">
            {entries.map((e) =>
              e.kind === "run" ? (
                <li key={e.run.id}>
                  <RunRow run={e.run} />
                </li>
              ) : (
                <PackRow key={e.id} entry={e} />
              ),
            )}
          </ul>
        </Card>
      )}
    </>
  );
}

function RunRow({ run: r, nested }: { run: Run; nested?: boolean }) {
  const [showResult, setShowResult] = useState(false);
  return (
    <>
      <div className={clsx(COLS, "py-2.5 transition-colors hover:bg-surface-2/50", nested && "bg-surface/40 sm:pl-10")}>
        <StatusDot status={DOT[r.status] ?? "draft"} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-[13px] font-medium">{r.agentName}</span>
            {!nested && <span className="chip">{TRIGGER_LABEL[r.trigger] ?? r.trigger}</span>}
          </div>
          <div className="truncate text-xs text-ink-3">
            {nested ? "" : `${relativeTime(r.startedAt)}${r.summary ? " · " : ""}`}
            {r.summary ?? ""}
          </div>
          {r.routineOutput && (
            <button className="mt-1 text-xs font-medium text-brand hover:underline" onClick={() => setShowResult(true)}>
              View result
            </button>
          )}
        </div>
        <span data-label="Time" className="activity-metric text-right text-xs tabular-nums text-ink-2">
          {r.endedAt ? fmtDuration(r.endedAt - r.startedAt) : "—"}
        </span>
        <span data-label="Tokens" className="activity-metric text-right text-xs tabular-nums text-ink-2">
          {fmtTokens(r.tokensIn + r.tokensOut)}
        </span>
        <span data-label="Cost" className="activity-metric text-right text-xs tabular-nums text-ink-2">
          {fmtUsd(r.costUsd)}
        </span>
        <span className="activity-status text-right">
          <Badge tone={TONE[r.status] ?? "neutral"}>{r.status}</Badge>
        </span>
      </div>
      {showResult && (
        <Modal open onClose={() => setShowResult(false)} title={`${r.agentName}’s routine result`}>
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">{r.routineOutput}</p>
        </Modal>
      )}
    </>
  );
}

function PackRow({ entry: e }: { entry: PackEntry }) {
  const [open, setOpen] = useState(false);
  const names = [...new Set(e.runs.map((r) => r.agentName))];
  return (
    <li>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={clsx(COLS, "w-full py-2.5 text-left transition-colors hover:bg-surface-2/50")}
      >
        <StatusDot status={DOT[e.status] ?? "draft"} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Icon
              name="chevron"
              size={12}
              className={clsx("shrink-0 text-ink-3 transition-transform", open && "rotate-90")}
            />
            <span className="truncate text-[13px] font-medium">{names.join(" → ")}</span>
            <span className="chip hidden sm:inline-flex">group chat</span>
          </div>
          <div className="truncate pl-5 text-xs text-ink-3">
            {relativeTime(e.startedAt)}
            {e.summary ? ` · ${e.summary}` : ""}
          </div>
        </div>
        <span data-label="Time" className="activity-metric text-right text-xs tabular-nums text-ink-2">
          {e.endedAt ? fmtDuration(e.endedAt - e.startedAt) : "—"}
        </span>
        <span data-label="Tokens" className="activity-metric text-right text-xs tabular-nums text-ink-2">
          {fmtTokens(e.tokens)}
        </span>
        <span data-label="Cost" className="activity-metric text-right text-xs tabular-nums text-ink-2">
          {fmtUsd(e.costUsd)}
        </span>
        <span className="activity-status text-right">
          <Badge tone={TONE[e.status] ?? "neutral"}>{e.status}</Badge>
        </span>
      </button>
      {open && (
        <ul className="divide-y divide-border border-t border-border">
          {e.runs.map((r) => (
            <li key={r.id}>
              <RunRow run={r} nested />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
