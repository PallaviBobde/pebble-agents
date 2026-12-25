import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import type { Agent, ChatMessage, RuntimeKind } from "@/types/domain";
import { ConnectChat } from "@/components/ConnectChat";
import { Button } from "@/components/ui";
import { useChat, type ChatTarget } from "@/hooks/useChat";
import { useChatConnections } from "@/hooks/useChatConnections";
import { failedTurn } from "@/lib/engine/conversationTurn";
import { pickAgent } from "@/lib/engine/packTurn";
import { isRestricted, runtimeFor } from "@/lib/security/agentPermissions";
import { classifyError } from "@/lib/shared/runError";
import { chatDrafts, saveChatDraft } from "@/lib/ui/chatDrafts";
import { useConversations } from "@/stores/conversations";
import { useGaps } from "@/stores/gaps";
import { useSettings } from "@/stores/settings";
import { ChatActions } from "./chat/ChatActions";
import { ChatHistory } from "./chat/ChatHistory";
import { Composer } from "./chat/Composer";
import { EmptyChat } from "./chat/EmptyChat";
import { AssistantMessage, UserMessage } from "./chat/Message";

/**
 * The chat thread, with one agent or with a whole pack. In a pack chat each
 * reply carries its author, and the composer shows who will answer next.
 */
export function Chat(
  target: ChatTarget & { initialConversationId?: string; onConversationChange?: (id: string) => void },
) {
  const { gap } = target;
  const newConversation = useConversations((s) => s.newConversation);
  const newPackConversation = useConversations((s) => s.newPackConversation);
  const conversations = useConversations((s) => s.conversations);
  const modelName = useSettings((s) => s.provider?.model);
  const defaultRuntime = useSettings((s) => s.runtime);

  const fresh = () => (gap ? newPackConversation(gap.id) : newConversation(target.agent.id));
  // Open on the latest desk chat, without creating one: creating while the
  // screen draws updates the store mid-render, and merely visiting left empty
  // "New chat" entries behind. The first send creates it instead.
  const [thread, setThread] = useState(() =>
    target.initialConversationId === "new"
      ? ""
      : (useConversations
          .getState()
          .conversations.find(
            (c) => c.id === target.initialConversationId && (gap ? c.gapId === gap.id : c.agentId === target.agent.id),
          )?.id ??
        useConversations
          .getState()
          .conversations.filter((c) => !c.origin && (gap ? c.gapId === gap.id : c.agentId === target.agent.id))
          .sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id ??
        ""),
  );
  const convId = thread.startsWith("draft:") ? "" : thread;
  const conv = useConversations((s) => s.get(convId));
  const ownerId = gap ? gap.id : target.agent.id;
  const ownConversations = useMemo(
    () =>
      conversations
        .filter((c) => (gap ? c.gapId === ownerId : c.agentId === ownerId))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [conversations, ownerId, gap],
  );

  const { send, stop, steer, streaming, runningElsewhere } = useChat(target, convId);
  const owner = (gap ? "pack:" : "agent:") + ownerId;
  const [draft, setDraftValue] = useState(() => chatDrafts(owner)?.get(thread) ?? "");
  const setDraft = (text: string) => {
    saveChatDraft(owner, thread, text);
    setDraftValue(text);
  };
  const [actionsOpen, setActionsOpen] = useState(false);
  const [saved, setSaved] = useState("");
  const [connection, setConnection] = useState<{ agent?: Agent; repair: boolean }>();
  const [reconnected, setReconnected] = useState<string>();
  const [collaborate, setCollaborate] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(60);
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const followRef = useRef(true);
  const messages = conv?.messages ?? [];
  // Who answers the message being typed: the agent itself, or the pack's pick.
  const agent: Agent | undefined = gap ? pickAgent(gap, messages, draft.trim()) : target.agent;
  const author = (m: ChatMessage) => (m.agentId && gap ? gap.agents.find((a) => a.id === m.agentId) : agent);
  const restricted = isRestricted(agent);
  const runtime = runtimeFor(agent, defaultRuntime);
  const connections = useChatConnections(runtime);
  const availability = connections.availability(runtime);
  const lastMessage = messages[messages.length - 1];
  const failure = failedTurn(messages);
  const retryAgent = gap && failure ? pickAgent(gap, messages, failure.request.content) : agent;
  const retryAuth = !!failure && failure.reply.id !== reconnected && classifyError(failure.reply.error) === "auth";
  const retryNeedsConnection =
    retryAuth || connections.availability(runtimeFor(retryAgent, defaultRuntime)) !== "ready";
  const needsReconnect =
    !!lastMessage?.error &&
    lastMessage.id !== reconnected &&
    (!lastMessage.agentId || lastMessage.agentId === agent?.id) &&
    classifyError(lastMessage.error) === "auth";
  const needsConnection = availability !== "ready" || needsReconnect;
  const title = gap ? gap.name : (agent?.name ?? "");
  const actionButton = useRef<HTMLButtonElement>(null);

  const pending = [...messages].reverse().find((m) => m.pending);
  const scrollRef = useRef<HTMLDivElement>(null);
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
    if (connection?.repair) setReconnected(lastMessage?.id);
    setConnection(undefined);
    requestAnimationFrame(() => taRef.current?.focus());
  };

  // Follow the newest message as it grows while streaming.
  const lastContent = conv?.messages[conv.messages.length - 1]?.content;
  const messageCount = conv?.messages.length;
  // A new step (a tool, a teammate asked) grows the reply as surely as text does.
  const lastSteps = conv?.messages[conv.messages.length - 1]?.toolCalls?.length;
  useEffect(() => {
    if (followRef.current && messageCount)
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "instant" });
  }, [convId, messageCount, lastContent, lastSteps]);

  // A reply still running in this chat — maybe started before you navigated
  // away and back — must finish first, or two replies interleave in one thread.
  const busy = streaming || runningElsewhere || !!pending;
  // A pack with no agents has nobody to answer.
  const nobody = !!gap && !agent;
  const switchChat = (id: string) => {
    setThread(id);
    setDraftValue(chatDrafts(owner)?.get(id) ?? "");
    target.onConversationChange?.(id.startsWith("draft:") ? "" : id);
    requestAnimationFrame(() => taRef.current?.focus());
    setHistoryOpen(false);
    setSaved("");
    setVisibleCount(60);
    setCollaborate(false);
    followRef.current = true;
    setAwayFromBottom(false);
  };
  const threadRef = useRef(thread);
  useEffect(() => {
    threadRef.current = thread;
  }, [thread]);
  /** A correction the reply ended without reading goes back in the composer. */
  const keepUnread = (into: string) => (lines: string) => {
    if (!lines) return;
    const text = [lines, chatDrafts(owner)?.get(into)].filter(Boolean).join("\n");
    saveChatDraft(owner, into, text);
    if (threadRef.current === into) setDraftValue(text);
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
      if (/^\/btw\s+\S/i.test(draft.trim()) && !afterTurnRef.current) {
        // The conversation already exists while a turn is running, so `convId`
        // is set here; nothing is created or stored from the effect below.
        afterTurnRef.current = {
          question: draft
            .trim()
            .replace(/^\/btw\b/i, "")
            .trim(),
          into: convId,
        };
        setDraft("");
      }
      return;
    }
    if (needsConnection) {
      openConnection();
      return;
    }
    followRef.current = true;
    setAwayFromBottom(false);
    let into = convId;
    if (!into) {
      into = fresh();
      setThread(into);
      target.onConversationChange?.(into);
    }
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
    followRef.current = true;
    setAwayFromBottom(false);
    void send(failure.request.content, convId, false, failure.reply.id).then(keepUnread(convId));
  };

  return (
    <div className="relative flex h-full">
      {historyOpen && (
        <ChatHistory
          owner={owner}
          conversations={ownConversations}
          thread={thread}
          onOpen={switchChat}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {/* Thread */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 px-2 py-2 sm:px-5">
          <Button
            variant="ghost"
            icon="clock"
            aria-haspopup="dialog"
            aria-expanded={historyOpen}
            className="h-9 px-3"
            onClick={() => setHistoryOpen(true)}
          >
            History
          </Button>
          {conv?.origin && (
            <span className="truncate text-xs text-ink-3">
              {conv.origin.kind === "telegram" ? "Telegram" : "Discord"} · {conv.origin.from}
            </span>
          )}
          <Button variant="outline" icon="plus" className="h-9 px-3" onClick={() => switchChat("")}>
            New chat
          </Button>
        </div>
        {/* Announce streamed replies to screen readers. "polite" so it waits
            for a pause rather than interrupting on every token. */}
        <div
          ref={scrollRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const away = el.scrollHeight - el.scrollTop - el.clientHeight > 100;
            followRef.current = !away;
            setAwayFromBottom(away);
          }}
          role="log"
          aria-live="polite"
          aria-label={`Conversation with ${title}`}
          className={clsx(
            "min-h-0 flex-1 overflow-y-auto px-4 sm:px-6",
            messages.length > 0 ? "pt-4 pb-8" : "flex flex-col py-4",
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
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.length > visibleCount && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    followRef.current = false;
                    setVisibleCount((n) => n + 60);
                  }}
                >
                  Show earlier messages
                </Button>
              )}
              {messages.slice(-visibleCount).map((m) =>
                m.role === "user" ? (
                  <UserMessage key={m.id} content={m.content} />
                ) : (
                  <AssistantMessage
                    key={m.id}
                    message={m}
                    author={author(m)?.name}
                    title={title}
                    showAuthor={!!gap}
                    conversationId={convId}
                    recovery={
                      failure?.reply.id === m.id &&
                      !busy && (
                        <div className="flex flex-wrap gap-2">
                          {failure.retryable && (
                            <Button variant="primary" onClick={retry}>
                              {retryNeedsConnection ? "Connect to retry" : "Try again"}
                            </Button>
                          )}
                          {!draft.trim() && (
                            <Button
                              variant="ghost"
                              onClick={() => {
                                setDraft(failure.request.content);
                                taRef.current?.focus();
                              }}
                            >
                              {failure.retryable ? "Edit message" : "Copy request to draft"}
                            </Button>
                          )}
                        </div>
                      )
                    }
                  />
                ),
              )}
            </div>
          )}
        </div>

        {awayFromBottom && messages.length > 0 && (
          <div className="flex justify-center py-2">
            <Button
              onClick={() => {
                followRef.current = true;
                setAwayFromBottom(false);
                scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "instant" });
              }}
            >
              Jump to latest ↓
            </Button>
          </div>
        )}
        {/* Composer */}
        <div className="px-3 pb-3 sm:px-6 sm:pb-4">
          <div className="relative mx-auto max-w-3xl">
            <Composer
              draft={draft}
              onDraft={setDraft}
              inputRef={taRef}
              placeholder={
                nobody
                  ? "Add an agent to this pack first (Pack settings → Agents)"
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
            />
            {runningElsewhere && (
              <p role="status" className="mt-2 text-sm text-ink-2">
                Finish or stop the running reply in your other chat first.
              </p>
            )}
            {!nobody && !needsConnection && !runningElsewhere && (
              <div className="mt-2 flex items-center justify-between gap-2 px-1 text-xs text-ink-3">
                <span className="truncate">
                  {runtime === "library"
                    ? modelName
                    : runtime === "codex"
                      ? "ChatGPT"
                      : runtime === "api"
                        ? "Claude API"
                        : "Claude Code"}
                </span>
                <span className="shrink-0">
                  {streaming ? "Enter to steer · /btw to ask later" : "Enter to send · Shift + Enter for a new line"}
                </span>
              </div>
            )}
            {saved && (
              <p role="status" className="mt-2 px-1 text-xs text-success">
                {saved}
              </p>
            )}
            {!nobody && needsConnection && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 px-1">
                <span className="text-xs text-ink-3">
                  {needsReconnect
                    ? "Your connection needs attention."
                    : availability === "checking"
                      ? "Checking your connection…"
                      : "Connect once to send messages."}
                </span>
                <Button variant="ghost" onClick={openConnection} className="text-brand">
                  {needsReconnect ? "Reconnect" : "Connect to chat"}
                </Button>
              </div>
            )}
            {gap && agent && !restricted && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-ink-3">
                <span>{collaborate ? `${agent.name} leads this reply` : `${agent.name} replies`}</span>
                <label
                  className="flex cursor-pointer items-center gap-2"
                  title="Allow up to three additional teammate runs for this message"
                >
                  <input
                    type="checkbox"
                    className="accent-brand"
                    checked={collaborate}
                    onChange={(e) => setCollaborate(e.target.checked)}
                  />
                  Ask the team <span className="hidden sm:inline">· uses more allowance</span>
                </label>
              </div>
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
