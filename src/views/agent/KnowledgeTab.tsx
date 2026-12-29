import clsx from "clsx";
import { Link } from "react-router-dom";
import { Icon } from "@/components/Icon";
import { AddDocumentButton, AddMemoryButton } from "@/components/knowledge/AddKnowledge";
import { DocumentsCard } from "@/components/knowledge/DocumentsCard";
import { NotesCard } from "@/components/knowledge/NotesCard";
import { ListCard, ROW } from "@/components/ListCard";
import { Toggle } from "@/components/ui";
import { useGaps } from "@/stores/gaps";
import { useMemory } from "@/stores/memory";
import type { Agent, Gap } from "@/types/domain";

/**
 * What an agent knows: its own documents and memory, then what its pack
 * shares with every agent in it (managed on the pack page, shown here so it's
 * clear the agent reads it too).
 */
export function KnowledgeTab({ agent }: { agent: Agent }) {
  const gap = useGaps((s) => s.findGap(agent.gapId));
  return (
    <div className="space-y-6">
      <DocumentsCard
        title="Documents"
        hint={`Only ${agent.name} reads these. Before each answer, the passages that match the question are handed to it.`}
        docs={agent.knowledge}
        add={<AddDocumentButton agentId={agent.id} label="Add" />}
        onRemove={(id) => useGaps.getState().removeKnowledge(agent.id, id)}
        removeBody={`The document is removed from ${agent.name}'s knowledge. This cannot be undone.`}
      />
      <AgentMemory agent={agent} />
      {gap && <SharedFromPack gap={gap} />}
    </div>
  );
}

function AgentMemory({ agent }: { agent: Agent }) {
  const updateAgent = useGaps((s) => s.updateAgent);
  const addSkill = useGaps((s) => s.addSkill);
  const toggleSkill = useGaps((s) => s.toggleSkill);

  // "Saves memories itself" IS the Memory skill — one switch, shown here
  // where it matters, not a second setting.
  const skill = agent.skills.find((s) => s.kind === "memory");
  const selfSaving = !!skill?.enabled;
  const setSelfSaving = (on: boolean) => {
    if (skill) toggleSkill(agent.id, skill.id);
    else if (on)
      addSkill(agent.id, { name: "Memory", kind: "memory", description: "Save facts to remember", enabled: true });
  };

  return (
    <NotesCard
      title="Memory"
      hint={`Facts only ${agent.name} keeps across conversations. The relevant ones are handed to it before every answer.`}
      owner={{ agentId: agent.id }}
      ownerName={agent.name}
      add={<AddMemoryButton agentId={agent.id} label="Add" />}
      settings={
        <li className="space-y-3 px-5 py-3.5">
          <Toggle
            checked={selfSaving}
            onChange={setSelfSaving}
            label="Let the agent save memories itself"
            description="In a chat with this agent they go here; in a pack chat they go to the pack's shared memory."
          />
          <Toggle
            checked={!!agent.reviewMemory}
            disabled={!selfSaving}
            onChange={(on) => updateAgent(agent.id, { reviewMemory: on })}
            label="Ask me before keeping them"
            description="New facts wait until you keep or discard them."
          />
        </li>
      }
    />
  );
}

/** Read-only: what the agent also gets from its pack. Edited on the pack page, one home. */
function SharedFromPack({ gap }: { gap: Gap }) {
  // Select the stable list, filter after: a selector returning a fresh array re-renders forever.
  const notes = useMemory((s) => s.notes);
  const shared = notes.filter((n) => !n.agentId && n.gapId === gap.id && n.status !== "pending");
  const docs = gap.knowledge ?? [];
  return (
    <ListCard
      title={`Also shared by ${gap.name}`}
      hint="Every agent in the pack reads these too."
      action={
        <Link to={`/gaps/${gap.id}?section=knowledge`} className="text-xs text-ink-3 hover:text-ink">
          Manage on the pack →
        </Link>
      }
      empty={docs.length === 0 && shared.length === 0 && "The pack shares nothing yet."}
    >
      {docs.map((d) => (
        <li key={d.id} className={ROW}>
          <Icon name="book" size={15} className="shrink-0 text-ink-3" />
          <span className="min-w-0 flex-1 truncate text-[13px]">{d.title}</span>
          <span className="chip">document</span>
        </li>
      ))}
      {shared.map((n) => (
        <li key={n.id} className={clsx(ROW, "items-start")}>
          <Icon name="memory" size={15} className="mt-0.5 shrink-0 text-ink-3" />
          <span className="min-w-0 flex-1 text-[13px]">{n.text}</span>
          <span className="chip">memory</span>
        </li>
      ))}
    </ListCard>
  );
}
