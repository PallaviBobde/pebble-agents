/** What goes into an agent turn and what comes out, whichever runtime serves it. */
import type { Agent, ChatMessage, ToolCall } from "@/types/domain";
import type { ClientTool, ToolContext } from "@/lib/tools";
import type { ChannelRef, TurnState } from "@/lib/security/approval";
import type { SteerQueue } from "./steer";

export interface AgentTurnOpts {
  onText: (delta: string) => void;
  onActivity?: (label: string) => void;
  /** Structured tool lifecycle: fired when a tool starts and when it finishes. */
  onTool?: (event: ToolCall) => void;
  signal?: AbortSignal;
  /** Claude Code session to resume (CLI runtime only). */
  resumeSessionId?: string;
  /** Hard cap on tool-use iterations to avoid runaway loops. */
  maxSteps?: number;
  /** Set when this turn answers an inbound channel message; see ToolContext. */
  channel?: ChannelRef;
  /**
   * True for channel and schedule runs — nobody is necessarily at the machine.
   * Unless the channel routes approvals to the owner's phone (`remote`), the
   * Claude Code runtime has its own machine tools withheld.
   */
  headless?: boolean;
  pairedRequest?: boolean;
  /** The teammate who asked for this turn, when it is a hand-off. */
  helping?: string;
  /** Extra tools for this turn only (a pack chat adds ask_teammate). */
  extraTools?: ClientTool[];
  /** Extra system text for this turn only (a pack chat's team roster). */
  extraSystem?: string;
  /** Start the turn already tainted: its input came from a turn that read outside content. */
  untrusted?: boolean;
  /** Part of a pack chat: facts the agent saves go to the pack's shared memory. */
  packChat?: boolean;
  /**
   * The conversation this turn belongs to. The record is keyed by it, so it must
   * match what `clearRecord` and `record_get` use. Standalone turns have no record.
   */
  conversationId?: string;
  /**
   * Live steering for this turn. The chat UI pushes lines into it while the turn
   * runs; each is delivered at the next model call, once. Notes left undelivered
   * are drained by the caller and sent as a follow-up.
   */
  steer?: SteerQueue;
}

export interface AgentTurnResult {
  servedModel?: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  incomplete?: string;
  /** New Claude Code session id (CLI runtime only). */
  sessionId?: string;
  /** The turn read outside content (a page, a file, command output). */
  untrusted?: boolean;
}

/** A turn that is ready to run: everything a runtime needs, assembled once in agentRun.ts. */
export interface PreparedTurn {
  agent: Agent;
  history: ChatMessage[];
  opts: AgentTurnOpts;
  ctx: ToolContext & { turn: TurnState };
  system: string;
  /** The latest user message. */
  userText: string;
  extra: ClientTool[];
}
