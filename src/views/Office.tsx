import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import clsx from "clsx";
import { BotFace } from "@/components/BotFace";
import { Floor } from "@/components/world/Floor";
import { Icon } from "@/components/Icon";
import { useNow } from "@/hooks/useNow";
import { relativeTime } from "@/lib/shared/format";
import { describeStep, elapsed } from "@/lib/ui/activity";
import { stageChatDraft } from "@/lib/ui/chatDrafts";
import { presenceOf, teamStatus } from "@/lib/ui/presence";
import { useGaps } from "@/stores/gaps";
import { usePresence } from "@/stores/presence";
import { useRuns } from "@/stores/runs";
import type { Agent, Gap } from "@/types/domain";

/** Walk around your team's office and see what everyone is really doing. */
export function OfficeView() {
  const gaps = useGaps((s) => s.gaps);
  const live = usePresence();
  const [selected, setSelected] = useState<string>();
  const agents = gaps.flatMap((g) => g.agents);
  const person = agents.find((a) => a.id === selected);
  if (!agents.length)
    return (
      <div className="grid h-screen place-items-center p-6 text-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">The office is empty</h1>
          <p className="mt-2 text-sm text-ink-2">Invite your first teammate and they'll move in.</p>
          <Link to="/marketplace" className="btn-primary mt-5">
            Meet the assistants
          </Link>
        </div>
      </div>
    );
  return (
    <div className="flex h-full">
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <Floor gaps={gaps} roam selected={selected} onSelect={setSelected} className="office-air h-full" />
        <header
          className="pointer-events-none absolute left-4 top-4 rounded-2xl bg-surface/85 px-4 py-3 shadow-soft backdrop-blur"
          data-tauri-drag-region
        >
          <h1 className="text-xl font-semibold tracking-tight">Office</h1>
          <p role="status" className="mt-0.5 text-sm text-ink-2">
            {teamStatus(agents, live)}
          </p>
        </header>
        {person ? (
          <Talk key={person.id} agent={person} onClose={() => setSelected(undefined)} />
        ) : (
          <p className="pointer-events-none absolute inset-x-0 bottom-5 text-center text-xs text-ink-3">
            Click someone to walk over. Drag to look around, scroll to zoom.
          </p>
        )}
      </div>
      <People gaps={gaps} selected={selected} onSelect={setSelected} />
    </div>
  );
}

/** Everyone by team and what they are on, so nobody has to be found on the floor. */
function People({ gaps, selected, onSelect }: { gaps: Gap[]; selected?: string; onSelect: (id: string) => void }) {
  const live = usePresence();
  return (
    <nav aria-label="People" className="hidden w-64 shrink-0 overflow-y-auto border-l border-border px-2 pb-3 lg:block">
      {gaps
        .filter((g) => g.agents.length)
        .map((g) => (
          <section key={g.id} aria-label={g.name}>
            <h2 className="truncate px-3 pb-1 pt-5 text-xs font-medium text-ink-3">{g.name}</h2>
            {g.agents.map((a) => {
              const { mood, says, turn } = presenceOf(a, live);
              return (
                <button
                  key={a.id}
                  onClick={() => onSelect(a.id)}
                  aria-pressed={a.id === selected}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left transition-colors hover:bg-surface-2/60 aria-pressed:bg-surface-2"
                >
                  <BotFace name={a.name} size={30} mood={mood} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{a.name}</span>
                    <span
                      className={clsx(
                        "block truncate text-xs",
                        mood === "ask" ? "text-warn" : turn ? "text-brand" : "text-ink-3",
                      )}
                    >
                      {says || (mood === "sleep" ? "Paused" : "Free")}
                    </span>
                  </span>
                </button>
              );
            })}
          </section>
        ))}
    </nav>
  );
}

/** Standing beside someone: what they are on, and a word with them. */
function Talk({ agent, onClose }: { agent: Agent; onClose: () => void }) {
  const [message, setMessage] = useState("");
  const navigate = useNavigate();
  const { turn, says, mood } = presenceOf(agent, usePresence());
  const last = useRuns((s) => s.runs.find((r) => r.agentId === agent.id && r.status !== "running"));
  const now = useNow(1000, !!turn);
  const calls = turn?.calls.slice(-4) ?? [];
  return (
    <section
      aria-label={`With ${agent.name}`}
      className="anim-pop absolute inset-x-4 bottom-4 mx-auto max-w-xl rounded-2xl border border-border bg-surface/95 p-4 shadow-soft backdrop-blur"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{agent.name}</h2>
          <p className="truncate text-sm text-ink-3">{agent.role}</p>
        </div>
        {turn && <span className="num text-xs text-ink-3">{elapsed(now - turn.startedAt)}</span>}
        <button className="btn-ghost h-7 w-7 px-0" aria-label="Step away" onClick={onClose}>
          <Icon name="x" size={15} />
        </button>
      </div>
      <div className="mt-2 text-sm text-ink-2">
        {turn ? (
          <>
            <p>{says}</p>
            {calls.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs text-ink-3">
                {calls.map((c) => {
                  const step = describeStep(c.name, c.input);
                  const running = c.status === "running";
                  return (
                    <li key={c.id} className="flex min-w-0 items-center gap-2">
                      <Icon name={running ? "clock" : c.status === "error" ? "x" : "check"} size={12} />
                      <span className="truncate">
                        {running ? step.active : step.done}
                        {step.detail && (!running || step.showDetailWhileRunning) ? `: ${step.detail}` : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        ) : mood === "ask" ? (
          <p>{says}</p>
        ) : last ? (
          <p className="line-clamp-2">
            {last.status === "success" ? "Last finished" : "Last tried"} {relativeTime(last.endedAt ?? last.startedAt)}
            {last.summary ? `: ${last.summary}` : "."}
          </p>
        ) : (
          <p>Free, and happy to help.</p>
        )}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (message.trim()) stageChatDraft(agent.id, message);
          navigate(`/agents/${agent.id}${message.trim() ? "?chat=new" : ""}`);
        }}
      >
        <input
          className="input"
          autoFocus
          aria-label={`Message ${agent.name}`}
          placeholder={`Say something to ${agent.name}…`}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <button className="btn-primary" type="submit">
          {message.trim() ? "Talk" : "Open chat"}
        </button>
      </form>
    </section>
  );
}
