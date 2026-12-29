import { useState } from "react";
import { ChatPanel } from "@/components/ChatPanel";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { BotFace, BotStack } from "@/components/BotFace";
import { presenceOf } from "@/lib/ui/presence";
import { usePresence } from "@/stores/presence";
import { useGaps } from "@/stores/gaps";
import { Button, EmptyState } from "@/components/ui";
import { BackButton, PageBody } from "@/components/Page";
import { Icon } from "@/components/Icon";
import { Chat } from "./agent/Chat";

const WIDE = "(min-width: 1280px)";

/** Talking to a whole pack: its agents answer and hand work to each other. */
export function PackChatView() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const gap = useGaps((s) => s.findGap(id));
  const requestedChat = params.get("chat");
  const { state } = useLocation();
  const viewKey = `${id}:${requestedChat ?? ""}:${state?.pick ?? ""}`;
  const live = usePresence();
  /** Undefined until chosen: shown only when the window is wide. */
  const [team, setTeam] = useState<boolean>();
  const [selected, setSelected] = useState<{ viewKey: string; id: string }>();

  if (!gap) {
    return (
      <PageBody>
        <EmptyState
          icon="grid"
          title="Group not found"
          action={<Button onClick={() => navigate("/agents")}>Back to chats</Button>}
        />
      </PageBody>
    );
  }

  const conversationId = selected?.viewKey === viewKey ? selected.id : requestedChat;
  const groupPath = `/agents/pack/${gap.id}${conversationId ? `?chat=${encodeURIComponent(conversationId)}` : ""}`;
  return (
    <div className="relative flex h-full">
      <div className="min-w-0 flex-1">
        <Chat
          key={viewKey}
          gap={gap}
          initialConversationId={requestedChat ?? undefined}
          onConversationChange={(id) => setSelected({ viewKey, id })}
          heading={
            <>
              <BackButton fallback="/agents" label="Chats" className="md:hidden" />
              <BotStack agents={gap.agents} size={28} />
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-sm font-semibold leading-tight">{gap.name}</h1>
                <p className="truncate text-xs text-ink-3">
                  Group chat · {gap.agents.length} {gap.agents.length === 1 ? "teammate" : "teammates"}
                </p>
              </div>
            </>
          }
          actions={
            <button
              className="btn-icon"
              aria-label="Teammates"
              title="Teammates"
              onClick={() => setTeam(!(team ?? window.matchMedia?.(WIDE).matches))}
            >
              <Icon name="agents" size={17} />
            </button>
          }
        />
      </div>
      <ChatPanel
        title="Teammates"
        open={team}
        footer={
          <Link to={`/gaps/${gap.id}`} className="btn-outline w-full">
            <Icon name="settings" size={15} /> Manage pack
          </Link>
        }
      >
        <nav aria-label="Chat with one teammate" className="px-2">
          {gap.agents.map((agent) => (
            <Link
              key={agent.id}
              to={`/agents/${agent.id}`}
              state={{ fromGroup: groupPath }}
              aria-label={`Chat with ${agent.name} one-on-one`}
              className="flex items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-surface-2/60"
            >
              <BotFace name={agent.name} size={34} mood={presenceOf(agent, live).mood} />
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium">{agent.name}</span>
                <span className="block truncate text-xs text-ink-3" title={agent.role}>
                  {agent.role}
                </span>
              </span>
            </Link>
          ))}
        </nav>
      </ChatPanel>
    </div>
  );
}
