import type { ReactNode } from "react";
import type { ChatMessage, ToolCall } from "@/types/domain";
import { BotFace, Buddy } from "@/components/BotFace";
import { Icon } from "@/components/Icon";
import { Markdown } from "@/components/Markdown";
import { Spinner } from "@/components/ui";
import { useNow } from "@/hooks/useNow";
import { fmtTokens, fmtUsd } from "@/lib/shared/format";
import { classifyError, recoveryMessage } from "@/lib/shared/runError";
import { currentStep, describeStep, elapsed } from "@/lib/ui/activity";
import { askedTeammate, presenceOf, spoken, type Ask } from "@/lib/ui/presence";
import { useGaps } from "@/stores/gaps";
import { usePresence } from "@/stores/presence";

export function UserMessage({ content }: { content: string }) {
  return (
    <div className="anim-rise flex justify-end">
      <div className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-surface-2 px-4 py-2.5 text-[15px] leading-relaxed text-ink">
        {content}
      </div>
    </div>
  );
}

/** A reply: its steps, its text, and what it is doing or how it failed. */
export function AssistantMessage({
  message: m,
  author,
  title,
  showAuthor,
  conversationId,
  recovery,
}: {
  message: ChatMessage;
  /** Who wrote it; undefined when that agent was removed. */
  author?: string;
  /** Whose chat this is: the face to show when the author is gone. */
  title: string;
  showAuthor: boolean;
  conversationId: string;
  /** Ways to retry a failed reply, shown under its error. */
  recovery?: ReactNode;
}) {
  return (
    <div className="anim-rise group/reply flex gap-3">
      <BotFace name={author ?? title} size={28} />
      <div className="min-w-0 flex-1 pt-0.5 text-[15px] leading-relaxed">
        {showAuthor && (
          <div className="mb-1 text-[13px] font-semibold leading-tight text-ink">{author ?? "Removed agent"}</div>
        )}
        {m.toolCalls && m.toolCalls.length > 0 && (
          <details className="mb-2 overflow-hidden rounded-xl open:border open:border-border">
            <summary className="w-fit cursor-pointer py-1 text-xs text-ink-3 hover:text-ink">
              {m.toolCalls.length} step{m.toolCalls.length === 1 ? "" : "s"}
            </summary>
            {m.toolCalls.map((tc) => (
              <ToolRow key={tc.id} call={tc} />
            ))}
          </details>
        )}
        {m.content && <Markdown content={m.content} conversationId={conversationId} />}
        {m.pending && (
          <LiveStatus author={author ?? title} calls={m.toolCalls} since={m.createdAt} writing={!!m.content} />
        )}
        {m.error && (
          <div className="mt-2 space-y-2 rounded-xl border border-warn/25 bg-warn/5 p-3">
            <p className="text-sm text-ink">
              {recoveryMessage(m.error === "Stopped." ? "cancelled" : classifyError(m.error))}
            </p>
            {recovery}
            {m.error !== "Stopped." && (
              <details className="text-xs text-ink-3">
                <summary className="cursor-pointer">Error details</summary>
                <p className="mt-1 whitespace-pre-wrap break-words">{m.error}</p>
              </details>
            )}
          </div>
        )}
        {m.usage && (
          <details className="mt-1 text-xs text-ink-3 opacity-0 transition-opacity focus-within:opacity-100 open:opacity-100 group-hover/reply:opacity-100">
            <summary className="w-fit cursor-pointer">Usage</summary>
            <div className="mt-1 flex gap-2">
              <span>{fmtTokens(m.usage.inputTokens + m.usage.outputTokens)} tok</span>
              {m.usage.costUsd > 0 && <span>{fmtUsd(m.usage.costUsd)}</span>}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}

/**
 * Who is on it right now and what they are doing: the author at work, or
 * everyone they have asked for help, with the words and the time beneath.
 */
function LiveStatus({
  author,
  calls = [],
  since,
  writing,
}: {
  author: string;
  calls?: ToolCall[];
  since: number;
  writing: boolean;
}) {
  const now = useNow(1000);
  const running = calls.some((c) => c.status === "running");
  const asks = calls.map(askedTeammate).filter((a) => a !== undefined);
  const helping = asks.some((a) => a.status === "running");
  return (
    <div className="mt-2">
      <div className="flex items-end">
        <Buddy
          name={author}
          mood={helping ? "talk" : running ? "work" : writing ? "talk" : "think"}
          face={helping ? "right" : undefined}
          className={helping ? "h-28 w-24" : "h-24 w-20"}
        />
        {helping && asks.map((ask) => <Helper key={ask.id} {...ask} />)}
      </div>
      <div className="flex min-w-0 items-center gap-2 text-xs text-ink-3">
        <span role="status" aria-live="polite" className="min-w-0 truncate">
          {currentStep(calls, writing)}…
        </span>
        <span aria-hidden className="num shrink-0">
          {elapsed(now - since)}
        </span>
      </div>
    </div>
  );
}

/** A teammate who was asked for help, saying what they are on until they are done. */
function Helper({ teammate, status, answer }: Ask) {
  const live = usePresence();
  const agent = useGaps((s) =>
    s.gaps.flatMap((g) => g.agents).find((a) => a.name.toLowerCase() === teammate.toLowerCase()),
  );
  const busy = status === "running";
  const presence = agent && busy ? presenceOf(agent, live) : undefined;
  return (
    <span className="flex w-48 flex-col items-center pt-14">
      <Buddy
        name={teammate}
        mood={busy ? (presence?.turn ? presence.mood : "think") : status === "error" ? "oops" : "done"}
        face="left"
        says={
          busy ? presence?.says || "On it!" : status === "error" ? "I couldn't do it." : spoken(answer, 60) || "Done!"
        }
        className="h-28 w-24"
      />
      <span className="text-xs font-medium text-ink-2">{teammate}</span>
    </span>
  );
}

function ToolRow({ call }: { call: ToolCall }) {
  const step = describeStep(call.name, call.input, call.output);
  // The detail appears once the call settles if the step is a machine action:
  // while it runs, an approval dialog shows the very same command.
  const detail = call.status !== "running" || step.showDetailWhileRunning ? step.detail : "";
  const icon =
    call.status === "running" ? (
      <Spinner size={12} />
    ) : (
      <Icon
        name={call.status === "error" ? "x" : "check"}
        size={12}
        className={call.status === "error" ? "text-danger" : "text-success"}
      />
    );
  const head = (
    <>
      <span className="grid w-3 shrink-0 place-items-center">{icon}</span>
      <span className="shrink-0 text-ink-2" title={call.name}>
        {call.status === "running" ? step.active : step.done}
      </span>
      {detail && <span className="min-w-0 truncate text-ink-3">{detail.slice(0, 200)}</span>}
    </>
  );
  if (!call.output) {
    return (
      <div className="flex items-center gap-2 border-b border-border px-2.5 py-1.5 text-xs last:border-b-0">{head}</div>
    );
  }
  return (
    <details className="group border-b border-border text-xs last:border-b-0">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-1.5 hover:bg-surface-2/50 [&::-webkit-details-marker]:hidden">
        {head}
        <Icon
          name="chevron"
          size={12}
          className="ml-auto shrink-0 text-ink-3 transition-transform group-open:rotate-90"
        />
      </summary>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap border-t border-border bg-bg/60 px-2.5 py-2 font-mono text-[11px] text-ink-3">
        {call.output.slice(0, 1500)}
      </pre>
    </details>
  );
}
