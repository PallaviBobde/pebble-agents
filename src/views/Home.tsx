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
import { tools } from "@/components/workspaceNav";
import type { Agent } from "@/types/domain";

const Floor = lazy(() => import("@/components/world/Floor").then((m) => ({ default: m.Floor })));

function StartChat({ people }: { people: Agent[] }) {
  const [id, setId] = useState("");
  const [message, setMessage] = useState("");
  const navigate = useNavigate();
  const person = people.find((p) => p.id === id) ?? people[0];
  if (!person)
    return (
      <Link to="/marketplace" className="btn-primary mt-5">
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
      className="relative mt-5 rounded-2xl border border-border-strong/50 bg-surface p-3 shadow-sm transition-colors focus-within:border-brand/80 focus-within:ring-2 focus-within:ring-brand/10"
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
        <div className="relative inline-flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-border bg-surface-2/60 py-1.5 pl-2 pr-3 text-sm hover:bg-surface-2 focus-within:ring-2 focus-within:ring-brand">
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
        .slice(0, 5),
    [conversations, gaps],
  );
  const assistants = gaps.filter((g) => g.agents.length > 0).slice(0, 6);

  const people = gaps.flatMap((g) => g.agents).filter((a) => a.status !== "paused");
  const live = usePresence();
  const navigate = useNavigate();
  // Whoever is busy comes first, so there is always something going on in the window.
  const busy = (a: Agent) => Number(live.turns.some((t) => t.agentId === a.id) || !!live.waiting[a.id]);
  const chosen = [...people].sort((a, b) => busy(b) - busy(a)).slice(0, 6);
  // In their usual order, so nobody changes desks when somebody starts work.
  const onShow = people.filter((a) => chosen.includes(a));
  return (
    <div className="mx-auto w-full max-w-5xl space-y-7 px-4 py-5 sm:px-7 lg:px-12 lg:py-9">
      <section
        className="home-intro relative isolate overflow-hidden rounded-3xl border border-border bg-surface p-4 sm:p-6"
        data-tauri-drag-region
      >
        <div className="flex items-start justify-between gap-4 px-1 pt-1">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
              {name ? `Hi, ${name}` : "What can we help with?"}
            </h1>
            <p role="status" className="mt-1.5 text-sm text-ink-2">
              {people.length ? teamStatus(people, live) : "Choose an assistant to get started."}
            </p>
          </div>
          {people.length > 0 && (
            <Link to="/office" className="btn-ghost shrink-0">
              Visit the office <Icon name="chevron" size={14} />
            </Link>
          )}
        </div>
        {people.length > 0 && (
          <Suspense fallback={<div className="h-56" />}>
            <Floor
              gaps={[{ ...gaps.find((g) => g.agents.length)!, id: "home", agents: onShow }]}
              onSelect={(id) => navigate(`/agents/${id}`)}
              names
              className="home-office -mx-4 -mb-6 mt-2 h-60 sm:-mx-6"
            />
          </Suspense>
        )}
        <StartChat people={people} />
      </section>
      {approvals > 0 && (
        <Link
          to="/remote"
          className="flex items-center gap-3 rounded-2xl border border-warn/30 bg-warn/10 p-4 text-sm text-warn"
        >
          <Icon name="shield" size={20} />
          <span className="flex-1">
            {approvals} action{approvals === 1 ? " needs" : "s need"} your OK to continue.
          </span>
          <Icon name="chevron" size={16} />
        </Link>
      )}
      {recent.length > 0 && (
        <section aria-label="Recent conversations">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Pick up where you left off</h2>

            <Link to="/agents" className="text-sm text-ink-2 hover:text-ink">
              All chats →
            </Link>
          </div>

          <div className="divide-y divide-border">
            {recent.map((c) => {
              const g = gaps.find((g) => (c.gapId ? g.id === c.gapId : g.agents.some((a) => a.id === c.agentId)))!;
              const who = c.gapId ? g.name : g.agents.find((a) => a.id === c.agentId)!.name;
              return (
                <Link
                  key={c.id}
                  to={conversationPath(c)}
                  className="flex items-center gap-4 rounded-xl px-2 py-3 hover:bg-surface-2/50"
                >
                  {c.gapId ? <BotStack agents={g.agents} size={34} max={2} /> : <BotFace name={who} size={34} />}
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-medium">{c.title}</h3>
                    <p className="mt-1 truncate text-xs text-ink-3">
                      {who} · {relativeTime(c.updatedAt)}
                    </p>
                  </div>
                  <Icon name="chevron" size={15} className="text-ink-3" />
                </Link>
              );
            })}
          </div>
        </section>
      )}
      <section aria-label="Your assistants">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Your assistants</h2>
          <Link
            to="/agents"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 hover:text-brand"
          >
            View all <Icon name="chevron" size={14} />
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {assistants.map((g) => {
            const solo = g.agents.length === 1 ? g.agents[0] : null;
            return (
              <Link
                key={g.id}
                to={chatPath(g)}
                className="card group flex min-w-0 items-center gap-3 p-4 transition-colors hover:border-brand/50 hover:bg-surface-2"
              >
                {solo ? <BotFace name={solo.name} size={48} /> : <BotStack agents={g.agents} size={36} max={2} />}
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-[15px] font-semibold">{solo?.name ?? g.name}</h3>
                  <p className="mt-0.5 truncate text-[13px] text-ink-3">
                    {solo?.role ?? `Group chat · ${g.agents.length} teammates`}
                  </p>
                </div>
                <Icon name="message" size={17} className="shrink-0 text-ink-3 group-hover:text-brand" />
              </Link>
            );
          })}
          <Link
            to="/marketplace"
            className="flex min-h-20 items-center gap-3 rounded-2xl border border-dashed border-border-strong/60 p-4 transition-colors hover:border-brand hover:bg-brand/5"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand/10 text-brand">
              <Icon name="compass" size={22} />
            </span>
            <div>
              <h3 className="font-medium">Explore assistants</h3>
              <p className="mt-0.5 text-[13px] text-ink-3">Find a specialist</p>
            </div>
          </Link>
        </div>
      </section>
      <section aria-label="Quick tools">
        <h2 className="mb-3 text-base font-semibold">Quick tools</h2>
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          {tools.slice(0, 4).map(({ to, icon, label }, i) => (
            <Link
              key={to}
              to={to}
              className="card group flex flex-col gap-3 p-4 transition-colors hover:border-brand/50 hover:bg-surface-2"
            >
              <span className="flex items-center justify-between">
                <span
                  className={
                    "grid size-9 place-items-center rounded-xl " +
                    [
                      "bg-violet-400/15 text-violet-400",
                      "bg-warn/15 text-warn",
                      "bg-success/15 text-success",
                      "bg-brand/15 text-brand",
                    ][i]
                  }
                >
                  <Icon name={icon} size={19} />
                </span>
                <Icon name="chevron" size={14} className="text-ink-3 group-hover:text-brand" />
              </span>
              <span>
                <span className="block font-medium">{label}</span>
                <span className="mt-0.5 block text-xs text-ink-3">
                  {["Gemini Flash Image", "4-second clips", "Phone setup", "Performance & tests"][i]}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <p className="text-sm text-ink-2">Want an assistant with your own instructions?</p>
        <CreateAssistant />
      </div>
    </div>
  );
}
