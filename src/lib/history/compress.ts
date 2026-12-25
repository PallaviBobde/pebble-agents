/**
 * Deterministic context compression.
 *
 * History is resent in full on every turn, so a long chat bills quadratically.
 * Keep a short work log when the whole transcript no longer fits.
 *
 *   1. Under budget: pass through untouched (no rewriting, keeps the prompt cache).
 *   2. Over budget: cut to HALF the budget, so the next few turns do not re-trim
 *      and invalidate the cache every single turn.
 *   3. The newest messages are kept whole, as many as fit; the last one always is.
 *   4. Older ones collapse into a work log: one line each, linking to the full
 *      text in the conversation record.
 *   5. If the log alone overflows, its oldest lines are elided with a count.
 *
 * No model is called.
 */
import { CHARS_PER_TOKEN, HISTORY_TOKEN_BUDGET } from "@/lib/models/aiConfig";
import { recordHref } from "./recordLink";

/** Newest messages kept whole when they fit. */
const KEEP_RECENT = 3;
/** Per-message cap inside a work log line. */
const LOG_LINE_CHARS = 160;
/** Links listed for elided messages. */
const MAX_HANDLES = 20;

export interface Piece {
  role: "user" | "assistant";
  text: string;
  /** Stable id in the conversation record, for `record://` links. */
  recordId?: string;
  conversation?: string;
}

export interface CompressResult {
  pieces: Piece[];
  /** True when the input came back unchanged. */
  untouched: boolean;
  /** Work-log lines elided because even they overflowed. */
  elided: number;
}

const total = (texts: { length: number }[]) => texts.reduce((n, t) => n + t.length, 0);

const href = (p: Piece) => (p.conversation && p.recordId ? recordHref(p.conversation, p.recordId) : undefined);

/** First and last non-empty line, capped, joined with an ellipsis. */
function condense(text: string): string {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return "";
  const first = lines[0];
  const last = lines[lines.length - 1];
  const joined = first === last ? first : `${first} … ${last}`;
  if (joined.length <= LOG_LINE_CHARS) return joined;
  // Slice by code point, not UTF-16 unit: cutting an emoji in half leaves a
  // lone surrogate, which serializes as a replacement char.
  return `${Array.from(joined)
    .slice(0, LOG_LINE_CHARS - 1)
    .join("")}…`;
}

/** One line of the work log for an older message. */
function logLine(p: Piece): string {
  const link = p.text.length > LOG_LINE_CHARS ? href(p) : undefined;
  return `${p.role === "user" ? "User" : "You"}: ${condense(p.text)}${link ? ` [open](${link})` : ""}`;
}

/**
 * Compress a history to roughly `budgetTokens`. Pure: the same input always
 * gives the same output. Never drops the newest message.
 */
export function compressHistory(history: Piece[], budgetTokens = HISTORY_TOKEN_BUDGET): CompressResult {
  const budget = Math.max(budgetTokens, 1) * CHARS_PER_TOKEN;
  if (total(history.map((p) => p.text)) <= budget) return { pieces: history, untouched: true, elided: 0 };
  const target = Math.floor(budget / 2);

  // Where the messages kept whole start. The current question is the one thing
  // the model cannot infer, so the newest message is never dropped for size.
  let start = Math.max(0, history.length - KEEP_RECENT);
  let keptChars = total(history.slice(start).map((p) => p.text));
  while (keptChars > target && history.length - start > 1) keptChars -= history[start++].text.length;
  // The request must open on a user message.
  while (start < history.length && history[start].role !== "user") keptChars -= history[start++].text.length;

  const older = history.slice(0, start);
  const kept = history.slice(start);
  if (older.length === 0) return { pieces: kept, untouched: false, elided: 0 };

  const lines = older.map(logLine);
  let logChars = total(lines);
  let elided = 0;
  while (lines.length - elided > 1 && logChars > Math.max(0, target - keptChars)) logChars -= lines[elided++].length;

  const header =
    elided > 0
      ? `[Earlier in this conversation: ${elided} earlier entries elided; here is the work log]`
      : "[Earlier in this conversation, condensed: work log]";
  // The line goes, the link stays, so the full text can still be opened.
  const handles = older.slice(0, elided).flatMap((p) => href(p) ?? []);
  const more = handles.length > MAX_HANDLES ? `, +${handles.length - MAX_HANDLES} more` : "";
  const manifest = handles.length
    ? [`[Recorded messages still available: ${handles.slice(0, MAX_HANDLES).join(", ")}${more}]`]
    : [];
  const log: Piece = { role: "user", text: [header, ...lines.slice(elided), ...manifest].join("\n") };
  return { pieces: [log, ...kept], untouched: false, elided };
}
