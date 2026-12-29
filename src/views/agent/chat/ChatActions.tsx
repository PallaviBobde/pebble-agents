import { useState } from "react";
import { AddDocumentDialog, AddMemoryDialog } from "@/components/knowledge/AddKnowledge";
import RoutineDialog from "@/components/RoutineDialog";
import { Button, Modal } from "@/components/ui";

/** The composer's "+": give the agent a document, a memory or a routine without leaving the chat. */
export function ChatActions({
  audience,
  agentId,
  gapId,
  onSaved,
  onClose,
}: {
  /** Who learns what is added. */
  audience: { agentId?: string; gapId?: string; audience: string };
  agentId?: string;
  gapId?: string;
  onSaved: (note: string) => void;
  onClose: () => void;
}) {
  const [action, setAction] = useState<"menu" | "document" | "memory" | "routine">("menu");
  return (
    <>
      {action === "menu" && (
        <Modal open onClose={onClose} title="Chat actions" width={400}>
          <div className="grid gap-2">
            <Button icon="book" className="justify-start" onClick={() => setAction("document")}>
              Add a document
            </Button>
            <Button icon="plus" className="justify-start" onClick={() => setAction("memory")}>
              Remember something
            </Button>
            <Button icon="clock" className="justify-start" onClick={() => setAction("routine")}>
              Schedule a routine
            </Button>
          </div>
        </Modal>
      )}
      {action === "document" && (
        <AddDocumentDialog {...audience} onSave={() => onSaved("Document added.")} onClose={onClose} />
      )}
      {action === "memory" && (
        <AddMemoryDialog {...audience} onSave={() => onSaved("Memory saved.")} onClose={onClose} />
      )}
      {action === "routine" && (
        <RoutineDialog agentId={agentId} gapId={gapId} onSave={() => onSaved("Routine scheduled.")} onClose={onClose} />
      )}
    </>
  );
}
