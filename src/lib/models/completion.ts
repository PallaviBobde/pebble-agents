/** One reply from a library model: Ollama through the native side, or an OpenAI-compatible API. */
import { nanoid } from "nanoid";
import type { Provider } from "@/types/domain";
import { useSettings } from "@/stores/settings";
import { invoke } from "@/lib/platform";
import type { AnyTool, ApiMessage, MessageResult, ToolDef, ToolUse } from "./claude";
import { TimeoutError, withDeadline } from "./claude/transport";

/** Note that a local model ran, so cleanup leaves it alone. */
export function markUsed(model: string) {
  useSettings.setState((s) => ({ lastUsed: { ...s.lastUsed, [model]: Date.now() } }));
}

function history(messages: ApiMessage[], local: boolean) {
  const rows: Record<string, unknown>[] = [];
  const names = new Map<string, string>();
  for (const { role, content } of messages) {
    if (typeof content === "string") {
      rows.push({ role, content });
      continue;
    }
    const calls = [];
    let text = "";
    for (const b of content) {
      if (b.type === "text") text += b.text;
      if (b.type === "tool_use") {
        names.set(b.id, b.name);
        calls.push({
          id: b.id,
          type: "function",
          function: { name: b.name, arguments: local ? b.input : JSON.stringify(b.input) },
        });
      }
      if (b.type === "tool_result") {
        const value =
          typeof b.content === "string"
            ? b.content
            : b.content.map((x) => (x.type === "text" ? x.text : "[Screenshot unavailable for this model]")).join("\n");
        rows.push({
          role: "tool",
          ...(local ? { tool_name: names.get(b.tool_use_id) } : { tool_call_id: b.tool_use_id }),
          content: value,
        });
      }
    }
    if (text || calls.length) rows.push({ role, content: text, ...(calls.length ? { tool_calls: calls } : {}) });
  }
  return rows;
}
interface Reply {
  content?: string;
  tool_calls?: { id?: string; function: { name: string; arguments: unknown } }[];
}
export function endpoint(base: string) {
  const url = new URL(base);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash)
    throw Error("Enter an HTTPS API base URL without credentials or parameters.");
  return url.href.replace(/\/+$/, "") + "/chat/completions";
}
/** Replies are not streamed, so this bounds the whole generation. */
const CLOUD_REPLY_MS = 300_000;

export async function completeModel(
  provider: Provider | undefined,
  system: string,
  messages: ApiMessage[],
  defs: AnyTool[],
  signal?: AbortSignal,
  onText?: (s: string) => void,
): Promise<MessageResult> {
  if (!provider) throw Error("Choose a model in Settings → Models.");
  signal?.throwIfAborted();
  const local = provider.kind === "local";
  const tools = defs
    .filter((t): t is ToolDef => !("type" in t))
    .map((t) => ({
      type: "function",
      function: { name: t.name, description: t.description, parameters: t.input_schema },
    }));
  const body = {
    model: provider.model,
    messages: [{ role: "system", content: system }, ...history(messages, local)],
    ...(tools.length ? { tools } : {}),
  };
  let reply: Reply, inputTokens: number, outputTokens: number, reason: string;
  if (local) {
    if (JSON.stringify(body).length > 20000)
      throw Error("This request is too large for the local context. Start a shorter chat or disable unused tools.");
    markUsed(provider.model);
    const id = nanoid();
    const cancel = () => void invoke("shell_cancel", { id }).catch(() => {});
    signal?.addEventListener("abort", cancel, { once: true });
    const r = await invoke<{ message: Reply; prompt_eval_count: number; eval_count: number; done_reason: string }>(
      "local_model",
      { op: "chat", model: provider.model, body, id },
    )
      .catch((error) => {
        signal?.throwIfAborted();
        throw error;
      })
      .finally(() => signal?.removeEventListener("abort", cancel));
    reply = r.message;
    inputTokens = r.prompt_eval_count;
    outputTokens = r.eval_count;
    reason = r.done_reason;
  } else {
    const deadline = withDeadline(CLOUD_REPLY_MS, signal);
    const request = async () => {
      const response = await fetch(endpoint(provider.base), {
        method: "POST",
        redirect: "error",
        signal: deadline.signal,
        headers: {
          "Content-Type": "application/json",
          ...(provider.key ? { Authorization: "Bearer " + provider.key } : {}),
        },
        body: JSON.stringify(body),
      });
      if (!response.ok)
        throw Error("Model provider returned HTTP " + response.status + ". Check the model, key and tool support.");
      return response.json();
    };
    const r = await request()
      .catch((error) => {
        if (deadline.timedOut)
          throw new TimeoutError(`The model provider did not respond within ${CLOUD_REPLY_MS / 1000}s.`);
        throw error;
      })
      .finally(deadline.dispose);
    reply = r.choices?.[0]?.message;
    reason = r.choices?.[0]?.finish_reason;
    inputTokens = r.usage?.prompt_tokens ?? 0;
    outputTokens = r.usage?.completion_tokens ?? 0;
  }
  signal?.throwIfAborted();
  const text = reply?.content ?? "";
  // Some providers number calls from zero in every reply; the loop needs each id once per turn.
  const used = new Set(
    messages.flatMap((m) =>
      typeof m.content === "string" ? [] : m.content.flatMap((b) => (b.type === "tool_use" ? b.id : [])),
    ),
  );
  const toolUses: ToolUse[] = (reply?.tool_calls ?? []).map((c) => {
    const input = typeof c.function.arguments === "string" ? JSON.parse(c.function.arguments) : c.function.arguments;
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      !tools.some((t) => t.function.name === c.function.name)
    )
      throw Error("Invalid model tool request.");
    const id = c.id && !used.has(c.id) ? c.id : nanoid();
    used.add(id);
    return { id, name: c.function.name, input: input as Record<string, unknown> };
  });
  if (typeof text !== "string" || (!text && !toolUses.length)) throw Error("The model returned no usable reply.");
  if (text) onText?.(text);
  return {
    text,
    inputTokens,
    outputTokens,
    toolUses,
    stopReason: reason === "length" ? "max_tokens" : toolUses.length ? "tool_use" : "end_turn",
    content: [
      ...(text ? [{ type: "text" as const, text }] : []),
      ...toolUses.map((t) => ({ type: "tool_use" as const, ...t })),
    ],
  };
}
