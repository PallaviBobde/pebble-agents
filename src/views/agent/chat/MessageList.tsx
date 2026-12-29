import { useState } from "react";
import { Button } from "@/components/ui";
import type { failedTurn } from "@/lib/engine/conversationTurn";
import type { Agent, ChatMessage } from "@/types/domain";
import { AssistantMessage, UserMessage } from "./Message";

const PAGE = 60;

/** The latest messages of one chat, with a way to try again under a failed reply. */
export function MessageList({
  messages,
  author,
  title,
  showAuthor,
  conversationId,
  onShowEarlier,
  failure,
  retryLabel,
  onRetry,
  onEdit,
}: {
  messages: ChatMessage[];
  author: (m: ChatMessage) => Agent | undefined;
  title: string;
  showAuthor: boolean;
  conversationId: string;
  onShowEarlier: () => void;
  failure?: ReturnType<typeof failedTurn>;
  retryLabel: string;
  onRetry: () => void;
  /** Put the failed request back in the composer; left out while a draft is there. */
  onEdit?: (text: string) => void;
}) {
  const [visibleCount, setVisibleCount] = useState(PAGE);
  return (
    <div className="mx-auto max-w-2xl space-y-7">
      {messages.length > visibleCount && (
        <Button
          variant="ghost"
          onClick={() => {
            onShowEarlier();
            setVisibleCount((n) => n + PAGE);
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
            showAuthor={showAuthor}
            conversationId={conversationId}
            recovery={
              failure?.reply.id === m.id && (
                <div className="flex flex-wrap gap-2">
                  {failure.retryable && (
                    <Button variant="primary" onClick={onRetry}>
                      {retryLabel}
                    </Button>
                  )}
                  {onEdit && (
                    <Button variant="ghost" onClick={() => onEdit(failure.request.content)}>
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
  );
}
