import { Link } from "react-router-dom";
import { BotFace } from "@/components/BotFace";
import { Icon } from "@/components/Icon";
import { AddDocumentButton, AddMemoryButton } from "@/components/knowledge/AddKnowledge";
import { DocumentsCard } from "@/components/knowledge/DocumentsCard";
import { NotesCard } from "@/components/knowledge/NotesCard";
import { ListCard, ROW } from "@/components/ListCard";
import { useGaps } from "@/stores/gaps";
import { useMemory } from "@/stores/memory";
import type { Agent, Gap } from "@/types/domain";

/** A pack's shared documents and memory, then what each agent knows alone. */
export function KnowledgeSection({ gap }: { gap: Gap }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <DocumentsCard
        title="Shared documents"
        hint="Every agent in the pack reads these, alongside its own."
        docs={gap.knowledge ?? []}
        add={<AddDocumentButton gapId={gap.id} label="Add" />}
        onRemove={(id) => useGaps.getState().removePackKnowledge(gap.id, id)}
        removeBody="The document is removed from the pack, for every agent in it. This cannot be undone."
      />
      <NotesCard
        title="Shared memory"
        hint="Facts every agent in the pack keeps in mind. Facts agents save during a pack chat land here."
        owner={{ gapId: gap.id }}
        ownerName={gap.name}
        add={<AddMemoryButton gapId={gap.id} label="Add" />}
      />
      {gap.agents.length > 0 && <OwnKnowledge agents={gap.agents} />}
    </div>
  );
}

/** What each agent knows that the others don't, one click from the pack. */
function OwnKnowledge({ agents }: { agents: Agent[] }) {
  const notes = useMemory((s) => s.notes);
  return (
    <div className="lg:col-span-2">
      <ListCard title="Known by one agent" hint="Each agent also has documents and memories of its own.">
        {agents.map((a) => {
          const mine = notes.filter((n) => n.agentId === a.id);
          const review = mine.filter((n) => n.status === "pending").length;
          const kept = mine.length - review;
          return (
            <li key={a.id}>
              <Link to={`/agents/${a.id}?tab=knowledge`} className={ROW}>
                <BotFace name={a.name} size={28} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{a.name}</span>
                {review > 0 && <span className="text-xs text-warn">{review} to review</span>}
                <span className="text-xs tabular-nums text-ink-3">
                  {a.knowledge.length} {a.knowledge.length === 1 ? "document" : "documents"} · {kept}{" "}
                  {kept === 1 ? "memory" : "memories"}
                </span>
                <Icon name="chevron" size={14} className="shrink-0 text-ink-3" />
              </Link>
            </li>
          );
        })}
      </ListCard>
    </div>
  );
}
