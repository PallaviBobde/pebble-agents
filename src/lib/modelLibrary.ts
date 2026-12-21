import { nanoid } from "nanoid";
import { useSettings } from "@/stores/settings";
import type { AnyTool, ApiMessage, MessageResult, ToolDef, ToolUse } from "./claude";
import { invoke, isDesktop } from "./platform";

export type Provider = { kind: "local"; model: string } | { kind: "cloud"; model: string; base: string; key: string };
export interface Library {
  ram: number;
  free: number;
  ready: boolean;
  models: { id: string; mb: number; installed: boolean }[];
}
export const library = () => invoke<Library>("local_model", { op: "list", model: "" });
export const freeBase = "https://openrouter.ai/api/v1";
const active = new Set<string>();
const month = 30 * 86400000;
function touch(model: string) {
  useSettings.setState((s) => ({ lastUsed: { ...s.lastUsed, [model]: Date.now() } }));
}
export function expired(id: string, now = Date.now()) {
  const { provider, lastUsed } = useSettings.getState();
  return (
    !active.has(id) &&
    !(provider?.kind === "local" && provider.model === id) &&
    !!lastUsed?.[id] &&
    now - lastUsed[id] >= month
  );
}
export async function maintainLibrary() {
  const { lastUsed, cleanup } = useSettings.getState();
  if (!isDesktop() || !cleanup || !lastUsed) return;
  const stale = Object.keys(lastUsed).filter((id) => expired(id));
  if (!stale.length) return;
  const { models } = await library();
  for (const id of stale) {
    if (!useSettings.getState().cleanup || !expired(id) || !models.some((m) => m.id === id && m.installed)) continue;
    active.add(id);
    try {
      await invoke("local_model", { op: "delete", model: id });
      useSettings.setState((s) => {
        const lastUsed = { ...s.lastUsed };
        delete lastUsed[id];
        const checkedModels = { ...s.checkedModels };
        delete checkedModels[id];
        return { lastUsed, checkedModels };
      });
    } finally {
      active.delete(id);
    }
  }
}
export async function activateLocal(model: string, download: boolean) {
  if (active.has(model)) throw Error("Model maintenance in progress. Try again shortly.");
  active.add(model);
  try {
    if (download)
      useSettings.setState((s) => {
        const checkedModels = { ...s.checkedModels };
        delete checkedModels[model];
        return { checkedModels };
      });
    if (download) await invoke("local_model", { op: "pull", model });
    touch(model);
    const provider = { kind: "local", model } as const;
    const result = await completeModel(
      provider,
      "Use the requested tool.",
      [{ role: "user", content: "Call forge_check with value hello." }],
      [
        {
          name: "forge_check",
          description: "Check the installation",
          input_schema: { type: "object", properties: { value: { type: "string" } }, required: ["value"] },
        },
      ],
    );
    const passed = result.toolUses.some((t) => t.name === "forge_check" && t.input.value === "hello");
    useSettings.setState((s) => ({ checkedModels: { ...s.checkedModels, [model]: passed } }));
    if (!passed) throw Error("The model failed the tool check. Your connection is unchanged.");
    useSettings.setState({ provider, runtime: "library" });
  } finally {
    active.delete(model);
  }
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
    touch(provider.model);
    const r = await invoke<{ message: Reply; prompt_eval_count: number; eval_count: number; done_reason: string }>(
      "local_model",
      { op: "chat", model: provider.model, body },
    );
    reply = r.message;
    inputTokens = r.prompt_eval_count;
    outputTokens = r.eval_count;
    reason = r.done_reason;
  } else {
    const response = await fetch(endpoint(provider.base), {
      method: "POST",
      redirect: "error",
      signal,
      headers: {
        "Content-Type": "application/json",
        ...(provider.key ? { Authorization: "Bearer " + provider.key } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok)
      throw Error("Model provider returned HTTP " + response.status + ". Check the model, key and tool support.");
    const r = await response.json();
    reply = r.choices?.[0]?.message;
    reason = r.choices?.[0]?.finish_reason;
    inputTokens = r.usage?.prompt_tokens ?? 0;
    outputTokens = r.usage?.completion_tokens ?? 0;
  }
  signal?.throwIfAborted();
  const text = reply?.content ?? "";
  const toolUses: ToolUse[] = (reply?.tool_calls ?? []).map((c) => {
    const input = typeof c.function.arguments === "string" ? JSON.parse(c.function.arguments) : c.function.arguments;
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      !tools.some((t) => t.function.name === c.function.name)
    )
      throw Error("Invalid model tool request.");
    return { id: c.id || nanoid(), name: c.function.name, input: input as Record<string, unknown> };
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

// Select once per turn. Never cross the user's local/cloud boundary or download on demand.
export async function routeModel(provider: Provider | undefined, prompt: string) {
  const { autoRoute, checkedModels } = useSettings.getState();
  if (!autoRoute || provider?.kind !== "local" || !checkedModels) return provider;
  const family = /\b(debug|code|python|typescript|javascript|sql|refactor|compiler|unit tests?)\b/i.test(prompt)
    ? "qwen2.5-coder"
    : /\b(reason|compare|analy[sz]e|calculate|plan|solve|translate)\b/i.test(prompt)
      ? "qwen3"
      : /\b(summari[sz]e|draft|rewrite|email|proofread)\b/i.test(prompt)
        ? "llama3.2"
        : null;
  if (!family || provider.model.startsWith(family + ":")) return provider;
  const available = await library();
  const candidate = available.models.find(
    (m) => m.installed && m.id.startsWith(family + ":") && checkedModels[m.id] && !active.has(m.id),
  );
  if (!candidate) return provider;
  touch(candidate.id);
  return { ...provider, model: candidate.id };
}

export async function benchmark(model: string) {
  const tasks = [
    ["What is 6 times 7?", "42"],
    ["Return the first word of 'maple tree'.", "maple"],
    ["What is the Python value of len([5,6,7])?", "3"],
  ];
  let correct = 0,
    tokens = 0;
  const start = performance.now();
  for (const [prompt, expected] of tasks) {
    const answer = await completeModel(
      { kind: "local", model },
      "Reply with only the answer. No punctuation or explanation.",
      [{ role: "user", content: prompt }],
      [],
    );
    if (answer.text.trim().toLowerCase() === expected) correct++;
    tokens += answer.outputTokens;
  }
  const seconds = Math.max(0.001, (performance.now() - start) / 1000);
  return { correct, seconds, tps: tokens / seconds };
}
