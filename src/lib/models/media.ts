/** Image and video models that run on this Mac (src-tauri/src/media.rs). */
import { invoke } from "@/lib/platform";
import { errorMessage } from "@/lib/shared/runError";
import { useMedia, type MediaKind } from "@/stores/media";
import { useSettings } from "@/stores/settings";

export interface MediaLibrary {
  ram: number;
  free: number;
  /** Only models that fit. `left` is what is still to download, in MB. */
  models: { id: string; kind: MediaKind; mb: number; left: number; installed: boolean }[];
}

export const mediaLibrary = () => invoke<MediaLibrary>("local_media", { op: "list" });

/** Remember the local model for a kind of work; undefined goes back to none. */
export function chooseLocal(kind: MediaKind | "voice", model: string | undefined): void {
  useSettings.setState((s) => ({ localMedia: { ...s.localMedia, [kind]: model } }));
}

async function job<T>(op: "pull" | "generate", model: string, prompt?: string): Promise<T | undefined> {
  if (useMedia.getState().job) return undefined;
  const id = `media-${Date.now()}`;
  useMedia.setState({ job: { id, model, op, startedAt: Date.now() }, error: undefined });
  try {
    return await invoke<T>("local_media", { op, model, prompt, id });
  } catch (e) {
    const text = errorMessage(e);
    if (text !== "Stopped.") useMedia.setState({ error: { model, text } });
    return undefined;
  } finally {
    useMedia.setState({ job: undefined });
  }
}

export const downloadMedia = (model: string) => job<null>("pull", model);

export async function generateMedia(kind: MediaKind, model: string, prompt: string): Promise<void> {
  const made = await job<{ mime: string; data: string }>("generate", model, prompt);
  if (!made) return;
  const bytes = Uint8Array.from(atob(made.data), (c) => c.charCodeAt(0));
  const old = useMedia.getState().results[kind];
  if (old) URL.revokeObjectURL(old.url);
  const blob = new Blob([bytes], { type: made.mime });
  const url = kind === "image" ? `data:${made.mime};base64,${made.data}` : URL.createObjectURL(blob);
  useMedia.setState((s) => ({ results: { ...s.results, [kind]: { blob, url, prompt } } }));
}

export function stopMedia(): void {
  const running = useMedia.getState().job;
  if (running) void invoke("shell_cancel", { id: running.id });
}

export async function removeMedia(kind: MediaKind, model: string): Promise<void> {
  await invoke("local_media", { op: "delete", model });
  if (useSettings.getState().localMedia?.[kind] === model) chooseLocal(kind, undefined);
}
