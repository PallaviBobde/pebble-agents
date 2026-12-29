import { Link, useNavigate } from "react-router-dom";
import { BotFace } from "@/components/BotFace";
import { Button, Card, EmptyState, StatusDot } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { useDialog } from "@/hooks/useDialog";
import { useGaps } from "@/stores/gaps";
import type { Agent, Gap } from "@/types/domain";
import { MODELS } from "@/lib/models/catalog";

export function AgentsSection({ gap }: { gap: Gap }) {
  const addAgent = useGaps((s) => s.addAgent);
  const navigate = useNavigate();
  // Agents are edited on their own page; here they are only listed, added and
  // removed, so an agent never has two forms.
  const add = () => navigate(`/agents/${addAgent(gap.id, { name: "New agent", role: "Assistant" }).id}`);

  return gap.agents.length === 0 ? (
    <Card>
      <EmptyState
        icon="agents"
        title="No agents in this pack"
        action={
          <Button variant="primary" icon="plus" onClick={add}>
            Add agent
          </Button>
        }
      />
    </Card>
  ) : (
    <>
      <ul className="grid gap-3 lg:grid-cols-2">
        {gap.agents.map((a) => (
          <AgentRow key={a.id} agent={a} />
        ))}
      </ul>
      <Button icon="plus" onClick={add}>
        Add agent
      </Button>
    </>
  );
}

function AgentRow({ agent }: { agent: Agent }) {
  const { confirm } = useDialog();
  const deleteAgent = useGaps((s) => s.deleteAgent);
  const model = MODELS.find((m) => m.id === agent.model)?.label ?? agent.model;
  return (
    <li className="card flex min-w-0 items-center gap-3 p-4">
      <Link to={`/agents/${agent.id}`} className="group flex min-w-0 flex-1 items-center gap-3">
        <BotFace name={agent.name} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-medium group-hover:text-brand-2">{agent.name}</span>
          <span className="block truncate text-xs text-ink-3">
            {agent.role} · {agent.skills.length} skills · {agent.knowledge.length} docs
          </span>
        </span>
        <span className="hidden shrink-0 items-center gap-1.5 text-xs text-ink-3 sm:flex">
          <StatusDot status={agent.status} />
          {model}
        </span>
      </Link>
      <button
        className="btn-ghost h-7 w-7 shrink-0 px-0 text-ink-3 hover:text-danger"
        aria-label={`Remove ${agent.name}`}
        onClick={async () => {
          if (
            await confirm({
              title: `Remove ${agent.name}?`,
              body: "The agent, its chats, documents and memories are deleted.",
              confirmLabel: "Remove",
            })
          )
            deleteAgent(agent.id);
        }}
      >
        <Icon name="trash" size={14} />
      </button>
    </li>
  );
}
