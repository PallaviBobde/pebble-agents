import { useEffect, useMemo, useRef, useState } from "react";
import type { ChatTarget } from "@/hooks/useChat";
import { chatDrafts, saveChatDraft } from "@/lib/ui/chatDrafts";
import { useConversations } from "@/stores/conversations";
import { useOpenChat } from "@/stores/openChat";

/**
 * Which conversation is open with an agent or a pack, and the unsent text in it.
 * `thread` is a conversation id, "draft:…" for a saved draft, or "" for a new chat.
 */
export function useThread({
  agent,
  gap,
  initialConversationId,
  onConversationChange,
}: ChatTarget & { initialConversationId?: string; onConversationChange?: (id: string) => void }) {
  const ownerId = gap ? gap.id : agent.id;
  const owner = (gap ? "pack:" : "agent:") + ownerId;
  const isPack = !!gap;
  const all = useConversations((s) => s.conversations);
  const conversations = useMemo(
    () =>
      all
        .filter((c) => (isPack ? c.gapId === ownerId : c.agentId === ownerId))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [all, ownerId, isPack],
  );
  // Open on the latest desk chat, without creating one: creating while the
  // screen draws updates the store mid-render, and merely visiting left empty
  // "New chat" entries behind. The first send creates it instead.
  const [thread, setThread] = useState(() =>
    initialConversationId === "new"
      ? ""
      : ((conversations.find((c) => c.id === initialConversationId) ?? conversations.find((c) => !c.origin))?.id ?? ""),
  );
  const convId = thread.startsWith("draft:") ? "" : thread;
  const conv = useConversations((s) => s.get(convId));
  useEffect(() => {
    useOpenChat.setState({ id: convId });
    return () => useOpenChat.setState({ id: "" });
  }, [convId]);

  const [draft, setDraftValue] = useState(() => chatDrafts(owner)?.get(thread) ?? "");
  const setDraft = (text: string) => {
    saveChatDraft(owner, thread, text);
    setDraftValue(text);
  };

  const open = (id: string) => {
    setThread(id);
    setDraftValue(chatDrafts(owner)?.get(id) ?? "");
    onConversationChange?.(id.startsWith("draft:") ? "" : id);
  };
  /** Start the conversation the first message goes into. */
  const create = () => {
    const { newConversation, newPackConversation } = useConversations.getState();
    const id = isPack ? newPackConversation(ownerId) : newConversation(ownerId);
    setThread(id);
    onConversationChange?.(id);
    return id;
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

  return { owner, thread, convId, conv, conversations, open, create, draft, setDraft, keepUnread };
}
