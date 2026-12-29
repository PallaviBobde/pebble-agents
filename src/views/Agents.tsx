import { Link } from "react-router-dom";
import { BotFace, BotStack } from "@/components/BotFace";
import { PageBody, PageHeader } from "@/components/Page";
import { CreateAssistant } from "@/components/CreateAssistant";
import { EmptyState } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { useGaps } from "@/stores/gaps";
import { chatPath } from "@/lib/ui/destinations";

/** Nothing open yet: pick who to talk to. Past chats are in the list beside this. */
export function AgentsView() {
  const gaps = useGaps((s) => s.gaps).filter((g) => g.agents.length);
  return (
    <div>
      <PageHeader
        title="Start a chat"
        subtitle="Talk to a whole pack, or to one agent."
        actions={gaps.length > 0 && <CreateAssistant quiet />}
      />
      <PageBody>
        {gaps.length ? (
          <ul className="grid items-start gap-3 lg:grid-cols-2">
            {gaps.map((g) => (
              <li key={g.id} className="card overflow-hidden">
                <Link
                  to={chatPath(g)}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2/50"
                >
                  <span className="flex min-w-9 shrink-0">
                    {g.agents.length === 1 ? (
                      <BotFace name={g.agents[0].name} size={36} />
                    ) : (
                      <BotStack agents={g.agents} size={30} max={3} />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {g.agents.length === 1 ? g.agents[0].name : g.name}
                    </span>{" "}
                    <span className="block truncate text-[13px] text-ink-3">
                      {g.agents.length === 1 ? g.agents[0].role : `Group chat · ${g.agents.length} teammates`}
                    </span>
                  </span>
                  <Icon name="chevron" size={14} className="shrink-0 text-ink-3" />
                </Link>
                {g.agents.length > 1 && (
                  <details className="px-4 pb-3">
                    <summary className="w-fit cursor-pointer text-xs text-ink-3 hover:text-ink">
                      Talk to one teammate
                    </summary>
                    <div className="mt-2 grid gap-x-2 sm:grid-cols-2">
                      {g.agents.map((a) => (
                        <Link
                          key={a.id}
                          to={`/agents/${a.id}`}
                          className="flex min-w-0 items-center gap-2.5 rounded-lg p-2 hover:bg-surface-2"
                        >
                          <BotFace name={a.name} size={28} />
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-medium">{a.name}</span>
                            <span className="block truncate text-xs text-ink-3">{a.role}</span>
                          </span>
                        </Link>
                      ))}
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon="message"
            title="Your next conversation starts here"
            body="Explore ready-made assistants or create your own."
            action={
              <div className="flex justify-center gap-2">
                <Link to="/marketplace" className="btn-primary">
                  Explore assistants
                </Link>
                <CreateAssistant quiet />
              </div>
            }
          />
        )}
      </PageBody>
    </div>
  );
}
