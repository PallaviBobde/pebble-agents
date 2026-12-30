import { create } from "zustand";

export type MediaKind = "image" | "video";

/** What Pebble Agents is making or downloading right now. Kept outside the page, so leaving it loses nothing. */
interface MediaState {
  job?: { id: string; model: string; op: "pull" | "generate"; startedAt: number };
  error?: { model: string; text: string };
  results: Partial<Record<MediaKind, { blob: Blob; url: string; prompt: string }>>;
}

export const useMedia = create<MediaState>(() => ({ results: {} }));
