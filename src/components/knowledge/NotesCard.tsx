import type { ReactNode } from "react";
import clsx from "clsx";
import { Icon } from "@/components/Icon";
import { ICON_BTN, ListCard, ROW } from "@/components/ListCard";
import { Button } from "@/components/ui";
import { useDialog } from "@/hooks/useDialog";
import { relativeTime } from "@/lib/shared/format";
import { useMemory, type MemoryNote } from "@/stores/memory";

/** One owner's memories (an agent's or a pack's): waiting ones to approve, then the kept ones. */
export function NotesCard({
  title,
  hint,
  owner,
  ownerName,
  add,
  settings,
}: {
  title: string;
  hint: string;
  owner: { agentId: string } | { gapId: string };
  ownerName: string;
  add: ReactNode;
  settings?: ReactNode;
}) {
  const { confirm } = useDialog();
  const notes = useMemory((s) => s.notes);
  const { remove, approve, reject, clearAgent, clearPack } = useMemory.getState();
  const belongs = (n: MemoryNote) =>
    "gapId" in owner ? !n.agentId && n.gapId === owner.gapId : n.agentId === owner.agentId;
  const kept = notes.filter((n) => belongs(n) && n.status !== "pending");
  const pending = notes.filter((n) => belongs(n) && n.status === "pending");

  const forgetAll = async () => {
    const ok = await confirm({
      title: `Forget everything in ${ownerName}'s ${title.toLowerCase()}?`,
      body: `All ${kept.length} memories are deleted. This can't be undone.`,
      confirmLabel: "Forget all",
    });
    if (!ok) return;
    if ("gapId" in owner) clearPack(owner.gapId);
    else clearAgent(owner.agentId);
  };

  return (
    <ListCard
      title={title}
      hint={hint}
      action={
        <div className="flex items-center gap-2">
          {kept.length > 0 && (
            <Button variant="ghost" className="hover:text-danger" onClick={forgetAll}>
              Forget all
            </Button>
          )}
          {add}
        </div>
      }
    >
      {settings}
      {pending.map((n) => (
        <li key={n.id} className={clsx(ROW, "items-start bg-warn/[0.04]")}>
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-warn" aria-label="Waiting for your OK" />
          <div className="min-w-0 flex-1 text-[13px]">
            {n.text}
            {n.proposedBy && <div className="text-[11px] text-ink-3">Proposed by {n.proposedBy}</div>}
          </div>
          <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => reject(n.id)}>
            Discard
          </Button>
          <Button variant="primary" icon="check" className="h-7 px-2 text-xs" onClick={() => approve(n.id)}>
            Keep
          </Button>
        </li>
      ))}
      {kept.length === 0 && pending.length === 0 ? (
        <li className="px-5 py-5 text-center text-xs text-ink-3">Nothing remembered yet.</li>
      ) : (
        kept.map((n) => (
          <li key={n.id} className={clsx(ROW, "items-start")}>
            <div className="min-w-0 flex-1 text-[13px]">{n.text}</div>
            <span className="num shrink-0 pt-0.5 text-[11px] text-ink-3">{relativeTime(n.createdAt)}</span>
            <button className={clsx(ICON_BTN, "-my-1")} aria-label="Forget" onClick={() => remove(n.id)}>
              <Icon name="x" size={14} />
            </button>
          </li>
        ))
      )}
    </ListCard>
  );
}
