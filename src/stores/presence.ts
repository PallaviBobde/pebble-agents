import { create } from "zustand";
import { nanoid } from "nanoid";
import type { ID, ToolCall } from "@/types/domain";

/**
 * What every agent is doing this moment. The engine writes it as turns run, and
 * the office, the chats and the prompts read it, so what you see is what is
 * happening. In memory only: nobody is mid-turn after a restart.
 */
export interface LiveTurn {
  id: ID;
  agentId: ID;
  startedAt: number;
  /** The teammate this turn is a favour for. */
  helping?: ID;
  calls: ToolCall[];
  /** The end of the reply so far. */
  saying: string;
}

interface PresenceStore {
  turns: LiveTurn[];
  /** Approvals each agent is waiting on you for. */
  waiting: Record<ID, number>;
  /** Agents who just finished, and whether it worked. Cleared after a moment. */
  finished: Record<ID, "ok" | "failed">;
}

export const usePresence = create<PresenceStore>(() => ({ turns: [], waiting: {}, finished: {} }));

const SAYING_CHARS = 160;
/** A reply streams many times a second; the room needs far fewer updates. */
const SAY_EVERY_MS = 200;
const FINISHED_MS = 6000;

interface TurnEvents {
  onText: (delta: string) => void;
  onTool?: (call: ToolCall) => void;
}

/** Report a turn as it runs. Returns the turn's callbacks, wrapped, and how to end it. */
export function trackTurn(agentId: ID, events: TurnEvents, helping?: ID) {
  const id = nanoid(8);
  const update = (patch: (turn: LiveTurn) => Partial<LiveTurn>) =>
    usePresence.setState((s) => ({ turns: s.turns.map((t) => (t.id === id ? { ...t, ...patch(t) } : t)) }));
  let text = "";
  let saidAt = 0;
  usePresence.setState((s) => ({
    turns: [...s.turns, { id, agentId, helping, startedAt: Date.now(), calls: [], saying: "" }],
    finished: without(s.finished, agentId),
  }));
  return {
    onText: (delta: string) => {
      text = (text + delta).slice(-SAYING_CHARS);
      const now = Date.now();
      if (now - saidAt >= SAY_EVERY_MS) {
        saidAt = now;
        update(() => ({ saying: text }));
      }
      events.onText(delta);
    },
    onTool: (call: ToolCall) => {
      // The output can be large and nobody in the room reads it.
      const { output: _output, ...seen } = call;
      text = "";
      update((t) => ({ saying: "", calls: [...t.calls.filter((c) => c.id !== call.id), seen] }));
      events.onTool?.(call);
    },
    end: (result?: "ok" | "failed") => {
      usePresence.setState((s) => ({
        turns: s.turns.filter((t) => t.id !== id),
        finished: result ? { ...s.finished, [agentId]: result } : s.finished,
      }));
      if (result)
        setTimeout(() => usePresence.setState((s) => ({ finished: without(s.finished, agentId) })), FINISHED_MS);
    },
  };
}

/** Mark an agent as waiting for your answer while `answer` is pending. */
export async function whileWaiting<T>(agentId: ID | undefined, answer: () => Promise<T>): Promise<T> {
  if (!agentId) return answer();
  const add = (n: number) =>
    usePresence.setState((s) => {
      const count = (s.waiting[agentId] ?? 0) + n;
      return { waiting: count > 0 ? { ...s.waiting, [agentId]: count } : without(s.waiting, agentId) };
    });
  add(1);
  try {
    return await answer();
  } finally {
    add(-1);
  }
}

function without<T>(record: Record<ID, T>, key: ID): Record<ID, T> {
  if (!(key in record)) return record;
  const { [key]: _gone, ...rest } = record;
  return rest;
}
