import { lazy, Suspense, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BotFace, BotStack } from "@/components/BotFace";
import { Icon } from "@/components/Icon";
import { CreateAssistant } from "@/components/CreateAssistant";
import { useGaps } from "@/stores/gaps";
import { usePresence } from "@/stores/presence";
import { teamStatus } from "@/lib/ui/presence";
import { useSettings } from "@/stores/settings";
import { useConversations } from "@/stores/conversations";
import { useChannelRuntime } from "@/stores/channelRuntime";
import { chatPath, conversationPath } from "@/lib/ui/destinations";
import { relativeTime } from "@/lib/shared/format";

import { stageChatDraft } from "@/lib/ui/chatDrafts";
import { Pills } from "@/components/ui";
import type { Agent, Gap } from "@/types/domain";

const Floor = lazy(() => import("@/components/world/Floor").then((m) => ({ default: m.Floor })));

function StartChat({ people }: { people: Agent[] }) {
  const [id, setId] = useState("");
  const [message, setMessage] = useState("");
  const navigate = useNavigate();
  const person = people.find((p) => p.id === id) ?? people[0];
  if (!person)
    return (
      <Link to="/marketplace" className="btn-primary w-fit">
        <Icon name="compass" />
        Explore assistants
      </Link>
    );
  const start = () => {
    if (message.trim()) stageChatDraft(person.id, message);
    navigate("/agents/" + person.id + "?chat=new");
  };
  return (
    <form
      className="relative rounded-2xl border border-border-strong/40 bg-surface p-2.5 transition-colors focus-within:border-brand/80 focus-within:ring-2 focus-within:ring-brand/10"
      onSubmit={(event) => {
        event.preventDefault();
        start();
      }}
    >
      <textarea
        aria-label="New message"
        aria-describedby="draft-hint"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            start();
          }
        }}
        rows={2}
        className="block max-h-48 min-h-14 w-full resize-none bg-transparent px-2 py-1 text-[15px] leading-6 text-ink outline-none placeholder:text-ink-3"
        placeholder={"Ask " + person.name + " anything…"}
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="relative inline-flex min-w-0 max-w-full items-center gap-2 rounded-xl py-1 pl-1.5 pr-2.5 text-[13px] hover:bg-surface-2 focus-within:ring-2 focus-within:ring-brand">
          <BotFace name={person.name} size={24} />
          <span className="max-w-40 truncate font-medium">{person.name}</span>
          <Icon name="chevron" size={14} className="rotate-90 text-ink-3" />
          <select
            aria-label="Assistant"
            value={person.id}
            onChange={(e) => setId(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          >
            {people.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name} · {p.role}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-3">
          <span id="draft-hint" className="hidden text-xs text-ink-3 lg:block">
            Review before sending
          </span>
          <button className="btn-primary" type="submit">
            Open chat <Icon name="arrowRight" size={16} />
          </button>
        </div>
      </div>
    </form>
  );
}
export function HomeView() {
  const gaps = useGaps((s) => s.gaps);
  const conversations = useConversations((s) => s.conversations);
  const name = useSettings((s) => s.userName);
  const approvals = useChannelRuntime((s) => s.approvals.length);
  const recent = useMemo(
    () =>
      conversations
        .filter(
          (c) =>
            c.messages.length > 0 &&
            gaps.some((g) => (c.gapId ? g.id === c.gapId : g.agents.some((a) => a.id === c.agentId))),
        )
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 6),
    [conversations, gaps],
  );
  const people = gaps.flatMap((g) => g.agents).filter((a) => a.status !== "paused");
  const live = usePresence();
  const navigate = useNavigate();
  // Whoever is busy comes first, so there is always something going on in the window.
  const busy = (a: Agent) => Number(live.turns.some((t) => t.agentId === a.id) || !!live.waiting[a.id]);
  const chosen = [...people].sort((a, b) => busy(b) - busy(a)).slice(0, 3);
  // In their usual order, so nobody changes desks when somebody starts work.
  const onShow = people.filter((a) => chosen.includes(a));
  return (
    <div className="anim-rise mx-auto grid w-full max-w-7xl gap-x-10 gap-y-8 px-5 pb-10 pt-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:px-8 lg:pt-10">
      <div className="min-w-0 space-y-8">
        <header className="space-y-5" data-tauri-drag-region>
          <div>
            <h1 className="text-balance break-words text-[26px] font-semibold leading-tight tracking-tight">
              {name ? `Hi, ${name}` : "What can we help with?"}
            </h1>
            <p role="status" className="mt-1 text-sm text-ink-3">
              {people.length ? teamStatus(people, live) : "Choose an assistant to get started."}
            </p>
          </div>
          {approvals > 0 && (
            <Link
              to="/remote"
              className="flex items-center gap-3 rounded-2xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn"
            >
              <Icon name="shield" size={18} />
              <span className="flex-1">
                {approvals} action{approvals === 1 ? " needs" : "s need"} your OK to continue.
              </span>
              <Icon name="chevron" size={16} />
            </Link>
          )}
          <StartChat people={people} />
        </header>
        <Team gaps={gaps} />
      </div>
      <div className="min-w-0 space-y-7">
        {people.length > 0 && (
          <section aria-label="Office" className="card overflow-hidden">
            <Suspense fallback={<div className="h-44 lg:h-56" />}>
              <Floor
                gaps={[{ ...gaps.find((g) => g.agents.length)!, id: "home", agents: onShow }]}
                onSelect={(id) => navigate(`/agents/${id}`)}
                names
                className="h-44 lg:h-56"
              />
            </Suspense>
            <Link
              to="/office"
              className="flex items-center justify-between px-4 py-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
            >
              Visit the office <Icon name="chevron" size={14} />
            </Link>
          </section>
        )}
        {recent.length > 0 && (
          <section aria-label="Recent conversations">
            <div className="mb-1 flex items-center justify-between px-2">
              <h2 className="text-[13px] font-semibold">Recent chats</h2>
              <Link to="/agents" className="text-xs text-ink-3 hover:text-ink">
                See all
              </Link>
            </div>
            {recent.map((c) => {
              const g = gaps.find((g) => (c.gapId ? g.id === c.gapId : g.agents.some((a) => a.id === c.agentId)))!;
              const who = c.gapId ? g.name : g.agents.find((a) => a.id === c.agentId)!.name;
              return (
                <Link
                  key={c.id}
                  to={conversationPath(c)}
                  className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-surface-2/60"
                >
                  <BotFace name={c.gapId ? g.agents[0].name : who} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{c.title}</span>
                    <span className="block truncate text-xs text-ink-3">
                      {who} · {relativeTime(c.updatedAt)}
                    </span>
                  </span>
                </Link>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}

type Show = "packs" | "agents";

/** Who you can talk to: whole packs, or single agents under the pack they belong to. */
function Team({ gaps }: { gaps: Gap[] }) {
  const [show, setShow] = useState<Show>("packs");
  const staffed = gaps.filter((g) => g.agents.length > 0);
  const packs = staffed.filter((g) => g.agents.length > 1);
  return (
    <section aria-label="Your team" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Pills<Show>
          label="Show"
          options={[
            { id: "packs", label: "Packs", count: packs.length },
            { id: "agents", label: "Single agents", count: staffed.reduce((n, g) => n + g.agents.length, 0) },
          ]}
          value={show}
          onChange={setShow}
        />
        <CreateAssistant quiet />
      </div>
      {show === "packs" ? (
        packs.length ? (
          <div className="grid gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
            {packs.map((g) => (
              <Link
                key={g.id}
                to={chatPath(g)}
                className="card flex min-w-0 items-center gap-3 p-3 transition-colors hover:border-border-strong/60 hover:bg-surface-2"
              >
                <BotStack agents={g.agents} size={30} max={3} />
                <span className="min-w-0">
                  <h3 className="truncate text-sm font-medium">{g.name}</h3>
                  <span className="block truncate text-xs text-ink-3">{g.agents.map((a) => a.name).join(", ")}</span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink-2">
            A pack is a team of agents that work together.{" "}
            <Link to="/marketplace" className="text-brand underline underline-offset-2">
              Find a pack
            </Link>
          </p>
        )
      ) : (
        <div className="space-y-5">
          {staffed.map((g) => (
            <section key={g.id} aria-label={g.name}>
              <h3 className="mb-1 px-2 text-[13px] font-medium text-ink-3">{g.name}</h3>
              <div className="grid gap-x-2.5 sm:grid-cols-2">
                {g.agents.map((a) => (
                  <Link
                    key={a.id}
                    to={`/agents/${a.id}`}
                    className="flex min-w-0 items-center gap-3 rounded-xl p-2 transition-colors hover:bg-surface-2"
                  >
                    <BotFace name={a.name} size={36} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{a.name}</span>
                      <span className="block truncate text-xs text-ink-3">{a.role}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
