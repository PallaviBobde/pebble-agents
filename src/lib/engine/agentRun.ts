/**
 * Agent run engine. One entry point — `runAgentTurn` — drives a single agent
 * response end to end, used by interactive chat, live channels, and scheduled
 * routines alike.
 *
 * This file prepares the turn; the runtime decides who serves it:
 *  - cliTurn.ts   — the local Claude Code or Codex CLI, which runs its own loop
 *  - modelTurn.ts — the Claude API or a library model, driven by loop.ts
 */

import type { Agent, ChatMessage } from "@/types/domain";
import { newTurn, taint, type ChannelRef } from "@/lib/security/approval";
import { isRestricted, runtimeFor } from "@/lib/security/agentPermissions";
import { trackTurn } from "@/stores/presence";
import { useSettings } from "@/stores/settings";
import { isAbortError } from "@/lib/shared/runError";
import { runCli } from "./cliTurn";
import { runModel } from "./modelTurn";
import { systemPrompt } from "./systemPrompt";
import type { AgentTurnOpts, AgentTurnResult, PreparedTurn } from "./types";

/** Run one agent turn. `history` ends with the latest user message. */
export async function runAgentTurn(
  agent: Agent,
  history: ChatMessage[],
  opts: AgentTurnOpts,
): Promise<AgentTurnResult> {
  opts.signal?.throwIfAborted();
  const { end, ...events } = trackTurn(agent.id, opts, opts.helping);
  try {
    const result = await serveTurn(agent, history, { ...opts, ...events });
    end(result.incomplete ? "failed" : "ok");
    return result;
  } catch (error) {
    end(opts.signal?.aborted || isAbortError(error) ? undefined : "failed");
    throw error;
  }
}

async function serveTurn(agent: Agent, history: ChatMessage[], opts: AgentTurnOpts): Promise<AgentTurnResult> {
  // Provenance is per-turn: a page read three turns ago shouldn't keep
  // shouting. Per-turn state (not a global) so a phone turn and a desktop
  // turn running at once can't taint each other.
  const turn = newTurn();
  if (opts.untrusted) taint(turn);
  const ctx: PreparedTurn["ctx"] = {
    agent,
    conversationId: opts.conversationId,
    onActivity: opts.onActivity,
    channel: opts.channel,
    turn,
    signal: opts.signal,
    headless: opts.headless,
    pairedRequest: opts.pairedRequest,
    packChat: opts.packChat,
  };
  const restricted = isRestricted(agent);
  if (restricted && opts.headless && !opts.pairedRequest) {
    throw new Error("This assistant needs a request from Pebble Agents or its paired chat.");
  }
  const runtime = runtimeFor(agent, useSettings.getState().runtime);
  const userText = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
  const system = await systemPrompt(agent, userText, opts);
  opts.signal?.throwIfAborted();

  const prepared = { agent, history, opts, ctx, system, userText, extra: restricted ? [] : (opts.extraTools ?? []) };
  return runtime === "api" || runtime === "library" ? runModel(runtime, prepared) : runCli(runtime, prepared);
}

/** Headless single-shot run (channels, schedules): a fresh conversation. */
export async function runAgentHeadless(
  agent: Agent,
  userText: string,
  opts?: {
    onText?: (d: string) => void;
    signal?: AbortSignal;
    channel?: ChannelRef;
  },
): Promise<AgentTurnResult> {
  const history: ChatMessage[] = [{ id: "u", role: "user", content: userText, createdAt: Date.now() }];
  return runAgentTurn(agent, history, {
    onText: opts?.onText ?? (() => {}),
    signal: opts?.signal,
    channel: opts?.channel,
    headless: true,
  });
}
