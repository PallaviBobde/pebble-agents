/** The Claude models Pebble Agents offers: one row each, and the renames of retired ids. */
import type { ModelId } from "@/types/domain";

/**
 * Everything the app needs to know about a model, in one place.
 *
 * One row per model, and the type system makes an incomplete row a compile
 * error — so `temperature` can never again be sent to a model that rejects it.
 *
 * Prices are USD per million tokens, per Anthropic list pricing.
 */
export interface ModelSpec {
  id: ModelId;
  label: string;
  blurb: string;
  price: { in: number; out: number };
  /** Whether temperature/top_p/top_k are accepted. Every current model rejects them. */
  sampling: boolean;
  /** Adaptive thinking + output_config.effort. Replaces the removed budget_tokens. */
  adaptiveThinking: boolean;
  /** Server-side web search tool version this model accepts. */
  webSearch: "web_search_20260209" | "web_search_20250305";
}

export const MODEL_SPECS: Record<ModelId, ModelSpec> = {
  "claude-opus-5-5": {
    id: "claude-opus-5-5",
    label: "Opus 5.5",
    blurb: "Most capable everyday model — deep reasoning & agentic work",
    price: { in: 4, out: 20 },
    sampling: false,
    adaptiveThinking: true,
    webSearch: "web_search_20260209",
  },
  "claude-sonnet-5-5": {
    id: "claude-sonnet-5-5",
    label: "Sonnet 5.5",
    blurb: "Balanced speed and quality",
    price: { in: 2, out: 10 },
    sampling: false,
    adaptiveThinking: true,
    webSearch: "web_search_20260209",
  },
  "claude-haiku-5-5": {
    id: "claude-haiku-5-5",
    label: "Haiku 5.5",
    blurb: "Fastest, lightest, cheapest",
    // Up to 100K prompt tokens; longer prompts bill at $0.50 / $2.50.
    price: { in: 0.1, out: 0.5 },
    sampling: false,
    adaptiveThinking: true,
    // The dynamic-filtering search variant is Opus/Sonnet only.
    webSearch: "web_search_20250305",
  },
  "claude-fable-5-1": {
    id: "claude-fable-5-1",
    label: "Fable 5.1",
    blurb: "Hardest, long-horizon work — needs usage credits",
    price: { in: 10, out: 50 },
    sampling: false,
    adaptiveThinking: true,
    webSearch: "web_search_20250305",
  },
};

/** Display order for pickers. Derived, so it can never drift from the specs. */
export const MODELS: ModelSpec[] = [
  MODEL_SPECS["claude-opus-5-5"],
  MODEL_SPECS["claude-sonnet-5-5"],
  MODEL_SPECS["claude-haiku-5-5"],
  MODEL_SPECS["claude-fable-5-1"],
];

/** Spec for a possibly-unknown id (a stale persisted model, say). */
export function modelSpec(id: string): ModelSpec | undefined {
  return MODEL_SPECS[id as ModelId];
}

/**
 * Model ids that shipped in earlier builds, mapped to their replacement.
 * Persisted agents and settings still carry the old strings, and a
 * stale id silently prices every run at $0 and leaves the model picker blank —
 * so each store migrates through this on rehydrate.
 */
export const MODEL_RENAMES: Record<string, ModelId> = {
  "claude-opus-4-8": "claude-opus-5-5",
  "claude-opus-5": "claude-opus-5-5",
  "claude-sonnet-4-6": "claude-sonnet-5-5",
  "claude-sonnet-5": "claude-sonnet-5-5",
  "claude-haiku-4-5-20251001": "claude-haiku-5-5",
  "claude-haiku-4-5": "claude-haiku-5-5",
  "claude-fable-5": "claude-fable-5-1",
};

/** Current id for a possibly-stale stored model id. */
export function currentModel<T extends string | undefined>(id: T): T | ModelId {
  return id && MODEL_RENAMES[id] ? MODEL_RENAMES[id] : id;
}
