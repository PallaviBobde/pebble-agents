import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import type { Agent, ChatMessage, RuntimeKind } from "@/types/domain";
import { ConnectChat } from "@/components/ConnectChat";
import { Button } from "@/components/ui";
import { classifyMidRun, useChat, type ChatTarget } from "@/hooks/useChat";
import { useChatConnections } from "@/hooks/useChatConnections";
import { useFollowScroll } from "@/hooks/useFollowScroll";
import { failedTurn } from "@/lib/engine/conversationTurn";
import { pickAgent } from "@/lib/engine/packTurn";
import { isRestricted, runtimeFor } from "@/lib/security/agentPermissions";
import { classifyError } from "@/lib/shared/runError";
import { useGaps } from "@/stores/gaps";
import { useSettings } from "@/stores/settings";
import { ChatActions } from "./chat/ChatActions";
import { ChatHeader } from "./chat/ChatHeader";
import { ChatHistory } from "./chat/ChatHistory";
import { ComposerStatus } from "./chat/ComposerStatus";
import { Composer } from "./chat/Composer";
import { EmptyChat } from "./chat/EmptyChat";
import { MessageList } from "./chat/MessageList";
import { useThread } from "./chat/useThread";

/**
 * The chat thread, with one agent or with a whole pack. In a pack chat each
 * reply carries its author, and the composer shows who will answer next.
 */
export function Chat(
  target: ChatTarget & {
    initialConversationId?: string;
    onConversationChange?: (id: string) => void;
    /** Who this chat is with, at the start of the header. */
    heading?: ReactNode;
    /** Buttons that belong to the page around the chat, at the end of the header. */
    actions?: ReactNode;
  },
) {
  const { gap } = target;
  const defaultRuntime = useSettings((s) => s.runtime);
  const { owner, thread, convId, conv, conversations, open, create, draft, setDraft, keepUnread } = useThread(target);
  const { send, stop, steer, streaming, runningElsewhere } = useChat(target, convId);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [saved, setSaved] = useState("");
  const [connection, setConnection] = useState<{ agent?: Agent; repair: boolean }>();
  const [reconnected, setReconnected] = useState<string>();
  const [collaborate, setCollaborate] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const messages = conv?.messages ?? [];
  const newest = messages[messages.length - 1];
  // A new step (a tool, a teammate asked) grows the reply as surely as text does.
  const {
    scrollRef,
    away: awayFromBottom,
    onScroll,
    follow,
    release,
    toEnd,
  } = useFollowScroll(
    newest ? [convId, messages.length, newest.content.length, newest.toolCalls?.length ?? 0].join(":") : "",
  );
  // Who answers the message being typed: the agent itself, or the pack's pick.
  const agent: Agent | undefined = gap ? pickAgent(gap, messages, draft.trim()) : target.agent;
  const author = (m: ChatMessage) => (m.agentId && gap ? gap.agents.find((a) => a.id === m.agentId) : agent);
  const restricted = isRestricted(agent);
  const runtime = runtimeFor(agent, defaultRuntime);
  const connections = useChatConnections(runtime);
  const availability = connections.availability(runtime);
  const failure = failedTurn(messages);
  const retryAgent = gap && failure ? pickAgent(gap, messages, failure.request.content) : agent;
  const retryAuth = !!failure && failure.reply.id !== reconnected && classifyError(failure.reply.error) === "auth";
  const retryNeedsConnection =
    retryAuth || connections.availability(runtimeFor(retryAgent, defaultRuntime)) !== "ready";
  const needsReconnect =
    !!newest?.error &&
    newest.id !== reconnected &&
    (!newest.agentId || newest.agentId === agent?.id) &&
    classifyError(newest.error) === "auth";
  const needsConnection = availability !== "ready" || needsReconnect;
  const title = gap ? gap.name : (agent?.name ?? "");
  const actionButton = useRef<HTMLButtonElement>(null);

  const pending = [...messages].reverse().find((m) => m.pending);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const openConnection = () => {
    if (needsReconnect && !failure?.retryable && !draft.trim()) {
      const unsent = messages[messages.length - 2];
      if (unsent?.role === "user") setDraft(unsent.content);
    }
    setConnection({ agent, repair: needsReconnect });
  };
  const connect = (next: RuntimeKind, key?: string) => {
    const settings = useSettings.getState();
    if (key) settings.setApiKey(key);
    if (!isRestricted(connection?.agent)) {
      if (connection?.agent?.runtime) useGaps.getState().updateAgent(connection.agent.id, { runtime: next });
      else settings.setRuntime(next);
    }
    if (connection?.repair) setReconnected(newest?.id);
    setConnection(undefined);
    requestAnimationFrame(() => taRef.current?.focus());
  };

  // A reply still running in this chat — maybe started before you navigated
  // away and back — must finish first, or two replies interleave in one thread.
  const busy = streaming || runningElsewhere || !!pending;
  // A pack with no agents has nobody to answer.
  const nobody = !!gap && !agent;
  const switchChat = (id: string) => {
    open(id);
    requestAnimationFrame(() => taRef.current?.focus());
    setHistoryOpen(false);
    setSaved("");
    setCollaborate(false);
    follow();
  };
  const submit = () => {
    if (!draft.trim() || nobody || runningElsewhere) return;
    // Mid-turn, this line goes to the running agent rather than starting a new
    // turn: a correction at the next model call, not a second conversation.
    if (busy) {
      if (streaming && steer(draft) === "steered") {
        setDraft("");
        return;
      }
      // `/btw` must not interrupt: hold it and send it when the turn settles.
      // The conversation already exists while a turn is running.
      const { note } = classifyMidRun(draft);
      if (note && !afterTurnRef.current) {
        afterTurnRef.current = { question: note, into: convId };
        setDraft("");
      }
      return;
    }
    if (needsConnection) {
      openConnection();
      return;
    }
    follow();
    const into = convId || create();
    void send(draft, into, collaborate).then(keepUnread(into));
    setCollaborate(false);
    setDraft("");
  };
  // A `/btw` typed mid-turn is answered as soon as that turn settles: queued in
  // `submit` (which also resolves the conversation) and fired here. No state is
  // written synchronously in this effect.
  const afterTurnRef = useRef<{ question: string; into: string } | null>(null);
  useEffect(() => {
    if (busy || !afterTurnRef.current || nobody) return;
    const { question, into } = afterTurnRef.current;
    afterTurnRef.current = null;
    void send(question, into, false);
  }, [busy, nobody, send]);

  const retry = () => {
    if (!failure?.retryable || busy || nobody) return;
    if (retryNeedsConnection) {
      setConnection({ agent: retryAgent, repair: retryAuth });
      return;
    }
    follow();
    void send(failure.request.content, convId, false, failure.reply.id).then(keepUnread(convId));
  };

  return (
    <div className="relative flex h-full">
      {historyOpen && (
        <ChatHistory
          owner={owner}
          conversations={conversations}
          thread={thread}
          onOpen={switchChat}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {/* Thread */}
      <div className="flex min-w-0 flex-1 flex-col">
        <ChatHeader
          title={title}
          heading={target.heading}
          origin={conv?.origin}
          actions={target.actions}
          historyOpen={historyOpen}
          onNew={() => switchChat("")}
          onHistory={() => setHistoryOpen(true)}
        />
        {/* Announce streamed replies to screen readers. "polite" so it waits
            for a pause rather than interrupting on every token. */}
        <div
          ref={scrollRef}
          onScroll={onScroll}
          role="log"
          aria-live="polite"
          aria-label={`Conversation with ${title}`}
          className={clsx(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6",
            messages.length > 0 ? "py-6" : "flex flex-col py-4",
          )}
        >
          {messages.length === 0 ? (
            <EmptyChat
              gap={gap}
              agent={agent}
              onPrompt={(prompt) => {
                setDraft(draft.trim() ? draft.trimEnd() + "\n" + prompt : prompt);
                taRef.current?.focus();
              }}
            />
          ) : (
            <MessageList
              key={convId}
              messages={messages}
              author={author}
              title={title}
              showAuthor={!!gap}
              conversationId={convId}
              onShowEarlier={release}
              failure={busy ? undefined : failure}
              retryLabel={retryNeedsConnection ? "Connect to retry" : "Try again"}
              onRetry={retry}
              onEdit={
                draft.trim()
                  ? undefined
                  : (text) => {
                      setDraft(text);
                      taRef.current?.focus();
                    }
              }
            />
          )}
        </div>

        {awayFromBottom && messages.length > 0 && (
          <div className="relative">
            <Button
              className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-surface-2 text-[13px] shadow-soft"
              onClick={() => {
                follow();
                toEnd();
              }}
            >
              Jump to latest ↓
            </Button>
          </div>
        )}
        {/* Composer */}
        <div className="px-3 pb-3 sm:px-6 sm:pb-5">
          <div className="relative mx-auto max-w-2xl">
            <Composer
              draft={draft}
              onDraft={setDraft}
              inputRef={taRef}
              placeholder={
                nobody
                  ? "Add an agent to this pack first (Packs → Agents)"
                  : streaming
                    ? "Steer the running agent, or /btw to ask without interrupting…"
                    : `Message ${title}…`
              }
              disabled={nobody}
              busy={busy}
              streaming={streaming}
              onSubmit={submit}
              onStop={stop}
              actionsRef={actionButton}
              onActions={
                restricted
                  ? undefined
                  : () => {
                      setSaved("");
                      setActionsOpen(true);
                    }
              }
            >
              {!nobody && (
                <ComposerStatus
                  connection={needsReconnect ? "broken" : availability}
                  runtime={runtime}
                  responder={gap && agent?.name}
                  onConnect={openConnection}
                  collaborate={collaborate}
                  onCollaborate={gap && !restricted ? setCollaborate : undefined}
                />
              )}
            </Composer>
            {runningElsewhere && (
              <p role="status" className="mt-2 text-sm text-ink-2">
                Finish or stop the running reply in your other chat first.
              </p>
            )}
            {saved && (
              <p role="status" className="mt-2 px-1 text-xs text-success">
                {saved}
              </p>
            )}
          </div>
        </div>
      </div>
      {actionsOpen && (
        <ChatActions
          audience={
            gap
              ? { gapId: gap.id, audience: `everyone in ${gap.name}` }
              : { agentId: target.agent.id, audience: target.agent.name }
          }
          agentId={agent?.id}
          gapId={gap?.id}
          onSaved={setSaved}
          onClose={() => {
            setActionsOpen(false);
            requestAnimationFrame(() => actionButton.current?.focus());
          }}
        />
      )}
      {connection && (
        <ConnectChat
          connections={connections}
          runtime={runtimeFor(connection.agent, defaultRuntime)}
          apiOnly={isRestricted(connection.agent)}
          forceSetup={connection.repair}
          assistant={connection.agent?.runtime ? connection.agent.name : undefined}
          onClose={() => setConnection(undefined)}
          onConnect={connect}
        />
      )}
    </div>
  );
}
