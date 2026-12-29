import { useMemo, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import clsx from "clsx";
import { BotFace, BotStack } from "./BotFace";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Icon } from "./Icon";
import { chatPath, conversationPath } from "@/lib/ui/destinations";
import { chatAge, chatSnippet } from "@/lib/ui/chatRows";
import { useConversations } from "@/stores/conversations";
import { useGaps } from "@/stores/gaps";
import { useOpenChat } from "@/stores/openChat";

const PAGE = 40;
const pick = () => ({ pick: Date.now() });

/** The list beside the open chat. A narrow window shows one or the other. */
export function ChatsLayout() {
  const { pathname } = useLocation();
  const index = pathname === "/agents";
  return (
    <div className="flex h-full flex-col md:flex-row">
      <ChatList className={index ? "max-h-[60%] md:max-h-none" : "hidden md:flex"} />
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </div>
    </div>
  );
}

/** Every conversation, newest first, with the team's faces on top to start a new one. */
export function ChatList({ className }: { className?: string }) {
  const gaps = useGaps((s) => s.gaps);
  const conversations = useConversations((s) => s.conversations);
  const open = useOpenChat((s) => s.id);
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const needle = q.trim().toLowerCase();
  const { staffed, total, byAge } = useMemo(() => {
    const staffed = gaps.filter((g) => g.agents.length && g.name.toLowerCase().concat(names(g)).includes(needle));
    const packs = new Map(gaps.map((g) => [g.id, g]));
    const people = new Map(gaps.flatMap((g) => g.agents.map((a) => [a.id, a] as const)));
    const rows = conversations
      .flatMap((chat) => {
        const pack = chat.gapId ? packs.get(chat.gapId) : undefined;
        const name = chat.gapId ? pack?.name : people.get(chat.agentId)?.name;
        if (!name || !chat.messages.length || !`${chat.title} ${name}`.toLowerCase().includes(needle)) return [];
        return [{ chat, name, pack }];
      })
      .sort((a, b) => b.chat.updatedAt - a.chat.updatedAt);
    const ages = new Map<string, typeof rows>();
    for (const row of rows.slice(0, limit)) {
      const age = chatAge(row.chat.updatedAt);
      ages.set(age, [...(ages.get(age) ?? []), row]);
    }
    return { staffed, total: rows.length, byAge: [...ages] };
  }, [conversations, gaps, needle, limit]);
  /** `pick` reopens a chat even when the address already names it, as after "New chat". */
  const go = (to: string) => navigate(to, { state: pick() });

  return (
    <section
      aria-label="Chats"
      className={clsx("flex shrink-0 flex-col border-b border-border md:w-72 md:border-b-0 md:border-r", className)}
    >
      <div className="flex h-14 shrink-0 items-center justify-between pl-5 pr-3" data-tauri-drag-region>
        <h2 className="text-[17px] font-semibold tracking-tight">Chats</h2>
        <Link to="/agents" className="btn-icon" aria-label="Start a chat" title="Start a chat">
          <Icon name="edit" size={17} />
        </Link>
      </div>
      <div className="relative mx-3 shrink-0">
        <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          type="search"
          aria-label="Search chats"
          autoComplete="off"
          className="input h-9 border-transparent bg-surface-2/60 py-0 pl-9"
          placeholder="Search…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setLimit(PAGE);
          }}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">
        {staffed.length > 0 && (
          <div className="flex gap-1 overflow-x-auto px-3 pb-1 pt-3 [scrollbar-width:none]">
            {staffed.map((g) => {
              const label = g.agents.length === 1 ? g.agents[0].name : g.name;
              const to = `${chatPath(g)}?chat=new`;
              return (
                <Link
                  key={g.id}
                  to={to}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey) return;
                    e.preventDefault();
                    go(to);
                  }}
                  title={`New chat with ${label}`}
                  aria-label={`New chat with ${label}`}
                  className="flex w-[58px] shrink-0 flex-col items-center gap-1.5 rounded-xl py-1.5 text-[11px] text-ink-2 transition-colors hover:bg-surface-2/60 hover:text-ink"
                >
                  <span className="grid h-11 place-items-center">
                    {g.agents.length === 1 ? (
                      <BotFace name={label} size={44} />
                    ) : (
                      <span className="grid size-11 grid-cols-2 place-items-center overflow-hidden rounded-full bg-surface-2 p-1">
                        {g.agents.slice(0, 4).map((a) => (
                          <BotFace key={a.id} name={a.name} size={17} />
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="w-full truncate text-center">{label}</span>
                </Link>
              );
            })}
          </div>
        )}
        {byAge.map(([age, rows]) => (
          <div key={age} role="group" aria-label={age} className="px-2">
            <h3 className="px-3 pb-1 pt-4 text-xs font-medium text-ink-3">{age}</h3>
            {rows.map(({ chat, name, pack }) => (
              <Link
                key={chat.id}
                to={conversationPath(chat)}
                aria-current={chat.id === open ? "true" : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey) return;
                  e.preventDefault();
                  if (chat.id !== open) go(conversationPath(chat));
                }}
                className="flex items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-surface-2/50 aria-[current]:bg-surface-2"
              >
                {pack ? (
                  <span className="grid w-9 place-items-center">
                    <BotStack agents={pack.agents.slice(0, 2)} size={23} max={2} />
                  </span>
                ) : (
                  <BotFace name={name} size={36} />
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{chat.title}</span>
                    {chat.origin && <Icon name="phone" size={12} className="shrink-0 text-ink-3" />}
                  </span>
                  <span className="block truncate text-xs text-ink-3">
                    {name} · {chatSnippet(chat)}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        ))}
        {total > limit && (
          <button className="btn-ghost mx-auto mt-2 flex" onClick={() => setLimit((n) => n + PAGE)}>
            Show more
          </button>
        )}
        {!total && (
          <p role="status" className="px-5 pt-6 text-[13px] text-ink-3">
            {needle ? "No chats match." : "Your chats will appear here."}
          </p>
        )}
      </div>
    </section>
  );
}

const names = (g: { agents: { name: string }[] }) => " " + g.agents.map((a) => a.name.toLowerCase()).join(" ");
