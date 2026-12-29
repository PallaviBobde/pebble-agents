/** Speech to text on this Mac with Whisper: the audio never leaves it. */

export const VOICE_MODELS = [
  { id: "onnx-community/whisper-tiny", name: "Whisper Tiny", mb: 41, note: "Fastest. Good for short, clear English." },
  { id: "onnx-community/whisper-base", name: "Whisper Base", mb: 77, note: "A good balance for everyday notes." },
  {
    id: "onnx-community/whisper-small",
    name: "Whisper Small",
    mb: 249,
    note: "Most accurate here, and better with accents and other languages. Slower.",
  },
];

const RATE = 16_000;
/** The same limit the cloud route has: a request, not a lecture. */
const MAX_TEXT = 1200;

type Transcriber = Awaited<
  ReturnType<typeof import("@huggingface/transformers").pipeline<"automatic-speech-recognition">>
>;
let loaded: { id: string; run: Promise<Transcriber> } | undefined;

function load(id: string, onProgress?: (percent: number) => void): Promise<Transcriber> {
  if (loaded?.id === id) return loaded.run;
  const previous = loaded?.run;
  const files = new Map<string, [number, number]>();
  const run = (async () => {
    // Free the other model first: two at once waste memory.
    await previous?.then((t) => t.dispose()).catch(() => {});
    const { pipeline, env } = await import("@huggingface/transformers");
    env.allowLocalModels = false;
    return pipeline("automatic-speech-recognition", id, {
      dtype: "q8",
      progress_callback: (p) => {
        if (p.status !== "progress") return;
        files.set(p.file, [p.loaded, p.total]);
        const all = [...files.values()];
        const total = all.reduce((n, [, t]) => n + t, 0);
        if (total) onProgress?.(Math.round((all.reduce((n, [l]) => n + l, 0) / total) * 100));
      },
    });
  })();
  loaded = { id, run };
  run.catch(() => {
    if (loaded?.run === run) loaded = undefined;
  });
  return run;
}

export const downloadVoice = async (id: string, onProgress: (percent: number) => void) =>
  void (await load(id, onProgress));

/** Which voice models are already on this Mac. */
export async function downloadedVoices(): Promise<string[]> {
  if (typeof caches === "undefined") return [];
  try {
    const urls = (await (await caches.open("transformers-cache")).keys()).map((r) => r.url);
    return VOICE_MODELS.map((m) => m.id).filter((id) => urls.some((u) => u.includes(id) && /decoder.*\.onnx/.test(u)));
  } catch {
    return [];
  }
}

/** Turn recorded speech (any audio file the Mac can open) into text. */
export async function transcribe(id: string, audio: ArrayBuffer): Promise<string> {
  let sound: AudioBuffer;
  try {
    // An offline context at Whisper's rate resamples while decoding.
    sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(audio);
  } catch {
    throw new Error("This Mac couldn’t open that recording. Updating macOS may help.");
  }
  const mono = new Float32Array(sound.length);
  for (let c = 0; c < sound.numberOfChannels; c++) {
    const from = sound.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += from[i] / sound.numberOfChannels;
  }
  const out = await (await load(id))(mono, { chunk_length_s: 30 });
  const text = (Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text).trim();
  if (!text || text.length > MAX_TEXT) throw new Error("Send a shorter, clearer voice note.");
  return text;
}
