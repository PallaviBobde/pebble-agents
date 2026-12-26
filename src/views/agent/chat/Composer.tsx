import { useLayoutEffect, type RefObject } from "react";
import { Icon } from "@/components/Icon";

const MAX_HEIGHT = 160;

/** The message box: grows with the text, sends on Enter, and steers or stops a running reply. */
export function Composer({
  draft,
  onDraft,
  inputRef,
  placeholder,
  disabled,
  busy,
  streaming,
  onSubmit,
  onStop,
  actionsRef,
  onActions,
}: {
  draft: string;
  onDraft: (text: string) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  placeholder: string;
  disabled: boolean;
  /** A reply is running somewhere, so a new turn cannot start. */
  busy: boolean;
  /** The running reply belongs to this chat, so it can be steered or stopped. */
  streaming: boolean;
  onSubmit: () => void;
  onStop: () => void;
  actionsRef: RefObject<HTMLButtonElement | null>;
  /** Opens the "+" menu; omitted for assistants that may not use it. */
  onActions?: () => void;
}) {
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (input) {
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight, MAX_HEIGHT) + "px";
    }
  }, [draft, inputRef]);

  return (
    <div className="relative flex items-end gap-2 rounded-2xl border border-border bg-surface p-2.5 shadow-sm transition-colors focus-within:border-brand/70 focus-within:ring-2 focus-within:ring-brand/10">
      {onActions && (
        <button
          type="button"
          ref={actionsRef}
          className="btn-ghost h-8 w-8 shrink-0 px-0"
          aria-label="Chat actions"
          title="Add a document, memory, or routine"
          disabled={disabled}
          onClick={onActions}
        >
          <Icon name="plus" size={17} />
        </button>
      )}
      <textarea
        aria-label="Message"
        ref={inputRef}
        value={draft}
        rows={1}
        placeholder={placeholder}
        disabled={disabled}
        className="max-h-40 min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-[15px] outline-none placeholder:text-ink-3"
        onChange={(e) => onDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            onSubmit();
          }
        }}
      />
      {streaming && draft.trim() && (
        <button className="btn-primary h-8 w-8 px-0" onClick={onSubmit} aria-label="Send while running">
          <Icon name="send" size={14} />
        </button>
      )}
      {streaming ? (
        <button className="btn-outline h-8 w-8 px-0 text-danger" onClick={onStop} title="Stop" aria-label="Stop">
          <Icon name="stop" size={14} />
        </button>
      ) : (
        <button
          className="btn-primary h-8 w-8 px-0"
          onClick={onSubmit}
          disabled={!draft.trim() || busy || disabled}
          title="Send (Enter)"
          aria-label="Send"
        >
          <Icon name="send" size={14} />
        </button>
      )}
    </div>
  );
}
