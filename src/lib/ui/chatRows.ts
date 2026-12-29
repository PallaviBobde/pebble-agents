import type { Conversation } from "@/types/domain";

/** Which heading a chat sits under in the list, by calendar day. */
export function chatAge(at: number, now = Date.now()): string {
  const day = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  // Rounded, because a day is 23 or 25 hours long when the clocks change.
  const days = Math.round((day(now) - day(at)) / 864e5);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return days < 7 ? "This week" : days < 30 ? "This month" : "Older";
}

/** The latest words of a chat on one plain line. */
export function chatSnippet(chat: Conversation): string {
  const last = chat.messages[chat.messages.length - 1];
  if (last?.pending) return "Working…";
  if (last?.error && !last.content) return "Didn’t finish";
  const text = (last?.content ?? "").slice(0, 300).replace(/```[\s\S]*?(```|$)/g, " ");
  const plain = text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^[\s>#\-*|]+|[*`|#]/gm, "");
  return (last?.role === "user" ? "You: " : "") + plain.replace(/\s+/g, " ").trim().slice(0, 90);
}
