/** The model library: which local models exist, get installed, checked, picked and cleaned up. */
import type { Provider } from "@/types/domain";
import { useSettings } from "@/stores/settings";
import { invoke, isDesktop } from "@/lib/platform";
import { completeModel, markUsed } from "./completion";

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
    markUsed(model);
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
  markUsed(candidate.id);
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
