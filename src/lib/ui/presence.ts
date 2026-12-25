/** Turns live state into how an agent looks and what it would say about it. */
import type { Agent, ID, ToolCall } from "@/types/domain";
import type { LiveTurn } from "@/stores/presence";
import { currentStep } from "./activity";

/** How a character holds itself. */
export type Mood = "idle" | "think" | "work" | "talk" | "ask" | "done" | "oops" | "sleep";

export interface Presence {
  mood: Mood;
  /** The speech bubble. Empty when there is nothing to say. */
  says: string;
  turn?: LiveTurn;
}

interface LiveState {
  turns: LiveTurn[];
  waiting: Record<ID, number>;
  finished: Record<ID, "ok" | "failed">;
}

/** Plain words from the end of a streaming reply: no Markdown, starting on a whole word. */
export function spoken(text: string, max = 90): string {
  const plain = text
    .replace(/[*_`#>|]+/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length <= max ? plain : "…" + plain.slice(-max).replace(/^\S*\s/, "");
}

export function presenceOf(agent: Pick<Agent, "id" | "status">, live: LiveState): Presence {
  const turn = live.turns.filter((t) => t.agentId === agent.id).pop();
  if (live.waiting[agent.id]) return { mood: "ask", says: "Can I go ahead?", turn };
  if (!turn) {
    const last = live.finished[agent.id];
    if (last === "ok") return { mood: "done", says: "Done!" };
    if (last === "failed") return { mood: "oops", says: "That didn't work." };
    return { mood: agent.status === "paused" ? "sleep" : "idle", says: "" };
  }
  const running = turn.calls.filter((c) => c.status === "running");
  const asked = running.map(askedTeammate).filter((a) => a !== undefined);
  if (asked.length) return { mood: "talk", says: `${asked.map((a) => a.teammate).join(", ")}, can you help?`, turn };
  if (running.length) return { mood: "work", says: currentStep(turn.calls), turn };
  if (turn.saying) return { mood: "talk", says: spoken(turn.saying), turn };
  return { mood: "think", says: turn.helping && !turn.calls.length ? "On it!" : currentStep(turn.calls), turn };
}

export interface Ask {
  id: ID;
  teammate: string;
  request: string;
  status: ToolCall["status"];
  answer: string;
}

/** The hand-off a tool call makes, when it is one. */
export function askedTeammate(call: ToolCall): Ask | undefined {
  if (call.name !== "ask_teammate" || !call.input || typeof call.input !== "object") return undefined;
  const { teammate, request } = call.input as Record<string, unknown>;
  if (typeof teammate !== "string" || !teammate) return undefined;
  return {
    id: call.id,
    teammate,
    request: typeof request === "string" ? request : "",
    status: call.status,
    answer: call.output ?? "",
  };
}

/** Everyone in a hand-off right now, the one who asked first. */
export function atTheTable(agentIds: ID[], turns: LiveTurn[]): ID[] {
  const seated = new Set<ID>();
  for (const t of turns) {
    if (!t.helping || !agentIds.includes(t.agentId) || !agentIds.includes(t.helping)) continue;
    seated.add(t.helping);
    seated.add(t.agentId);
  }
  return [...seated];
}

/** "Scout is searching the web" for one busy agent, a count for more. */
export function teamStatus(agents: Agent[], live: LiveState): string {
  const waiting = agents.filter((a) => live.waiting[a.id]);
  if (waiting.length === 1) return `${waiting[0].name} needs your OK.`;
  if (waiting.length) return `${waiting.length} teammates need your OK.`;
  const busy = agents.filter((a) => live.turns.some((t) => t.agentId === a.id));
  if (busy.length === 0) return "Everyone's free.";
  if (busy.length === 1) return `${busy[0].name} is working on something.`;
  if (busy.length === 2) return `${busy[0].name} and ${busy[1].name} are working.`;
  return `${busy.length} teammates are working.`;
}
