/** A turn Pebble Agents drives itself: the Claude API, or the model library, with Pebble Agents' own tools. */
import { nanoid } from "nanoid";
import { completeModel } from "@/lib/models/completion";
import { routeModel } from "@/lib/models/library";
import { costFor, streamMessage } from "@/lib/models/claude";
import { addTools, buildTools, runTool } from "@/lib/tools";
import { READ_LIMIT } from "@/lib/tools/files";
import { recordHref } from "@/lib/history/recordLink";
import { recordPiece, recordRequest } from "@/lib/history/record";
import { apiHistory } from "@/lib/history/context";
import { useSettings } from "@/stores/settings";
import { runLoop } from "./loop";
import type { AgentTurnResult, PreparedTurn } from "./types";

export async function runModel(
  runtime: "api" | "library",
  { agent, history, opts, ctx, system, userText, extra }: PreparedTurn,
): Promise<AgentTurnResult> {
  const settings = useSettings.getState();
  const { model, temperature, maxTokens } = agent;
  const provider = runtime === "library" ? await routeModel(settings.provider, userText) : undefined;
  const { defs, executors } = buildTools(agent);
  addTools(defs, executors, extra);
  const conversation = opts.conversationId;
  const turnId = nanoid();
  const messages = apiHistory(
    history,
    agent.id,
    conversation,
    runtime === "library" && provider?.kind === "local" ? 1600 : undefined,
  );
  const messagesAtStart = messages.length;
  const result = await runLoop(
    messages,
    {
      complete: (messages, container) =>
        runtime === "library"
          ? completeModel(provider, system, messages, defs, opts.signal, opts.onText)
          : streamMessage(
              { apiKey: settings.apiKey, model, system, messages, temperature, maxTokens, tools: defs, container },
              { signal: opts.signal, onText: opts.onText },
            ),
      record: async (request, offset) =>
        conversation
          ? recordRequest(conversation, turnId, request, Math.max(offset, messagesAtStart), true)
          : request.length,
      execute: async ({ id, name, input }, step) => {
        opts.onTool?.({ id, name, input, status: "running" });
        const out = await runTool(name, input, executors, ctx);
        const text = typeof out === "string" ? out : out.text;
        const recordId =
          conversation && name !== "read_record"
            ? await recordPiece(conversation, `${conversation}/${turnId}/${step}/${id}`, "tool", text)
            : undefined;
        opts.onTool?.({ id, name, input, output: text, recordId, status: text.startsWith("Error") ? "error" : "done" });
        if (conversation && recordId && typeof out === "string" && text.length > READ_LIMIT && executors.read_record) {
          return (
            text.slice(0, READ_LIMIT).replace(/[\uD800-\uDBFF]$/, "") +
            "\n[Output shortened. Full output](" +
            recordHref(conversation, recordId) +
            ")"
          );
        }
        return out;
      },
    },
    ctx.turn,
    opts,
  );
  return {
    ...result,
    ...(provider ? { servedModel: provider.model } : {}),
    costUsd:
      runtime === "library" && provider?.kind === "local"
        ? 0
        : costFor(
            runtime === "library" ? (provider?.model ?? "") : model,
            result.inputTokens,
            result.outputTokens,
            settings.priceOverrides,
          ),
  };
}
