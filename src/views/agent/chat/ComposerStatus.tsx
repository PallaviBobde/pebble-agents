import type { useChatConnections } from "@/hooks/useChatConnections";
import { useSettings } from "@/stores/settings";
import type { RuntimeKind } from "@/types/domain";

const MODEL_NAMES: Partial<Record<RuntimeKind, string>> = {
  codex: "ChatGPT",
  api: "Claude API",
  "claude-code": "Claude Code",
};

/** The line under the message box: who answers and with what, or how to connect. */
export function ComposerStatus({
  connection,
  runtime,
  responder,
  onConnect,
  collaborate,
  onCollaborate,
}: {
  connection: ReturnType<ReturnType<typeof useChatConnections>["availability"]> | "broken";
  runtime: RuntimeKind;
  /** Which agent of a pack replies next. */
  responder?: string;
  onConnect: () => void;
  collaborate: boolean;
  /** Left out where teammates can't be asked to help. */
  onCollaborate?: (on: boolean) => void;
}) {
  const modelName = useSettings((s) => s.provider?.model);
  return (
    <>
      {connection !== "ready" ? (
        <>
          <span className="min-w-0 truncate">
            {connection === "broken"
              ? "Your connection needs attention."
              : connection === "checking"
                ? "Checking your connection…"
                : "Connect once to send messages."}
          </span>
          <button type="button" className="shrink-0 font-medium text-brand hover:underline" onClick={onConnect}>
            {connection === "broken" ? "Reconnect" : "Connect to chat"}
          </button>
        </>
      ) : (
        <span className="min-w-0 truncate" title="Enter sends. Shift + Enter starts a new line.">
          {responder ? `${responder} ${collaborate ? "leads" : "replies"} · ` : ""}
          {MODEL_NAMES[runtime] ?? modelName}
        </span>
      )}
      {onCollaborate && (
        <label
          className="ml-auto flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 hover:bg-surface-2 hover:text-ink has-[:checked]:bg-brand/[.15] has-[:checked]:text-brand"
          title="Lets up to three teammates help with this message. Uses more of your allowance."
        >
          <input
            type="checkbox"
            className="size-3.5 accent-brand"
            checked={collaborate}
            onChange={(e) => onCollaborate(e.target.checked)}
          />
          Ask the team
        </label>
      )}
    </>
  );
}
