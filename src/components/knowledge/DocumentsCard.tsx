import { useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { ICON_BTN, ListCard, ROW } from "@/components/ListCard";
import { Modal } from "@/components/ui";
import { useDialog } from "@/hooks/useDialog";
import { relativeTime } from "@/lib/shared/format";
import type { KnowledgeDoc } from "@/types/domain";

/** One owner's documents (an agent's or a pack's), to read or delete. */
export function DocumentsCard({
  title,
  hint,
  docs,
  add,
  onRemove,
  removeBody,
}: {
  title: string;
  hint: string;
  docs: KnowledgeDoc[];
  add: ReactNode;
  onRemove: (id: string) => void;
  removeBody: string;
}) {
  const { confirm } = useDialog();
  const [reading, setReading] = useState<KnowledgeDoc>();
  return (
    <>
      <ListCard
        title={title}
        hint={hint}
        action={add}
        empty={docs.length === 0 && "No documents yet. Add a PDF, notes or an export."}
      >
        {docs.map((d) => (
          <li key={d.id} className={ROW}>
            <Icon name="book" size={15} className="shrink-0 text-ink-3" />
            <div className="min-w-0 flex-1">
              <button
                className="block max-w-full truncate text-[13px] font-medium hover:text-brand"
                title={`Read ${d.title}`}
                onClick={() => setReading(d)}
              >
                {d.title}
              </button>
              <div className="num text-[11px] text-ink-3">
                {(d.bytes / 1024).toFixed(1)} KB · {relativeTime(d.addedAt)}
              </div>
            </div>
            <button
              className={ICON_BTN}
              aria-label={`Delete document ${d.title}`}
              onClick={async () => {
                if (await confirm({ title: `Delete "${d.title}"?`, body: removeBody })) onRemove(d.id);
              }}
            >
              <Icon name="trash" size={14} />
            </button>
          </li>
        ))}
      </ListCard>
      {reading && (
        <Modal open title={reading.title} onClose={() => setReading(undefined)} width={700}>
          <div className="whitespace-pre-wrap break-words rounded-lg bg-bg p-4 text-sm leading-relaxed text-ink-2">
            {reading.content || "This document has no text to preview."}
          </div>
        </Modal>
      )}
    </>
  );
}
