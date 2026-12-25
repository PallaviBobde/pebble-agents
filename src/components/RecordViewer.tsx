import { useEffect, useState } from "react";
import { Modal } from "@/components/ui";
import { readPiece, type RecordedPiece } from "@/lib/history/record";
import { parseRecordHref } from "@/lib/history/recordLink";

/** Shows the full text behind a `record://` link: a tool output or a condensed message. */
export function RecordViewer({ href, onClose }: { href: string; onClose: () => void }) {
  // Mounted per href by the caller (`key={record}`), so a new record gets fresh
  // state instead of the previous record's text under a new title.
  const parsed = parseRecordHref(href);
  const conversation = parsed?.conversation;
  const id = parsed?.id;
  const [piece, setPiece] = useState<RecordedPiece | null>(null);
  const [missing, setMissing] = useState(parsed === null);

  useEffect(() => {
    if (conversation === undefined || id === undefined) return;
    let live = true;
    void readPiece(conversation, id).then((got) => {
      if (!live) return;
      if (got) setPiece(got);
      else setMissing(true);
    });
    return () => {
      live = false;
    };
  }, [conversation, id]);

  const title = missing
    ? "Record gone"
    : piece
      ? `${piece.kind} · ${piece.bytes.toLocaleString()} bytes`
      : "Recorded output";
  return (
    <Modal open onClose={onClose} title={title} width={672}>
      <pre className="max-h-[65vh] overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-ink-2">
        {missing
          ? "This output was pruned from the record (conversations keep their newest 2000 pieces)."
          : (piece?.text ?? "Loading…")}
      </pre>
    </Modal>
  );
}
