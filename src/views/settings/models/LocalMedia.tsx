import { useEffect, useState } from "react";
import { Badge, Button, Card, CardHeader, Field, Progress } from "@/components/ui";
import {
  chooseLocal,
  downloadMedia,
  generateMedia,
  mediaLibrary,
  removeMedia,
  stopMedia,
  type MediaLibrary,
} from "@/lib/models/media";
import { isDesktop, openExternal } from "@/lib/platform";
import { saveMedia } from "@/lib/platform/saveFile";
import { errorMessage } from "@/lib/shared/runError";
import { useMedia, type MediaKind } from "@/stores/media";
import { useSettings } from "@/stores/settings";

const ABOUT: Record<string, { name: string; note: string; page: string }> = {
  "sdxs-512": {
    name: "SDXS",
    note: "The quickest. Simple pictures from a short description.",
    page: "akleine/sdxs-512",
  },
  "dreamshaper-8-lcm": {
    name: "DreamShaper 8",
    note: "More detail and better faces. Takes longer.",
    page: "Lykon/dreamshaper-8-lcm",
  },
  "wan2.1-1.3b": {
    name: "Wan 2.1 (small)",
    note: "Silent 2-second clips. Slow: on a Mac with 8 GB of memory one clip can take many minutes.",
    page: "Wan-AI/Wan2.1-T2V-1.3B",
  },
};

const gb = (mb: number) => (mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${mb} MB`);

/** Image or video models for this Mac: download one, press Use, and make something right here. */
export function LocalMedia({ kind, active }: { kind: MediaKind; active: boolean }) {
  const { job, error } = useMedia();
  const chosen = useSettings((s) => s.localMedia?.[kind]);
  const [info, setInfo] = useState<MediaLibrary>();
  const [problem, setProblem] = useState("");
  const [revision, setRevision] = useState(0);
  const show = active && isDesktop();
  const pulling = job?.op === "pull";
  useEffect(() => {
    if (!show) return;
    let current = true;
    const read = () =>
      mediaLibrary().then(
        (data) => {
          if (current) {
            setInfo(data);
            setProblem("");
          }
        },
        (e) => {
          if (current) setProblem(errorMessage(e));
        },
      );
    void read();
    // A download reports itself through how much is left.
    const timer = pulling ? setInterval(() => void read(), 2000) : undefined;
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [show, pulling, revision]);

  const models = info?.models.filter((m) => m.kind === kind) ?? [];
  const using = models.find((m) => m.id === chosen && m.installed);
  const what = kind === "image" ? "picture" : "clip";
  return (
    <>
      {using && <Create kind={kind} model={using.id} />}
      <Card>
        <CardHeader
          title={kind === "image" ? "Image models for your Mac" : "Video models for your Mac"}
          hint={
            info
              ? `Chosen for ${info.ram} GB of memory and ${Math.floor(info.free / 1000)} GB of free space. Free to use, and nothing you type leaves your Mac.`
              : isDesktop()
                ? problem || "Checking what your Mac can run…"
                : "Models on your computer need the Pebble Agents app on an Apple silicon Mac."
          }
        />
        {info && !models.length && (
          <p className="text-sm text-ink-2">Nothing fits right now. Free some disk space, or switch to Cloud above.</p>
        )}
        <ul className="divide-y divide-border">
          {models.map((m) => {
            const about = ABOUT[m.id] ?? { name: m.id, note: "", page: "" };
            const mine = job?.model === m.id && job.op === "pull";
            const total = Math.max(m.mb, m.left);
            const percent = Math.min(99, Math.round((1 - m.left / total) * 100));
            return (
              <li key={m.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1 basis-60">
                    <h3 className="flex items-center gap-2 text-sm font-medium">
                      {about.name}
                      {using?.id === m.id && <Badge tone="success">In use</Badge>}
                    </h3>
                    <p className="mt-1 text-[13px] text-ink-2">{about.note}</p>
                    <p className="mt-1 text-xs text-ink-3">
                      {m.installed ? `Downloaded · ${gb(m.mb)}` : gb(m.mb)}
                      {about.page && (
                        <>
                          {" · "}
                          <button
                            className="underline underline-offset-2 hover:text-ink"
                            onClick={() => void openExternal("https://huggingface.co/" + about.page)}
                          >
                            About and license
                          </button>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {mine ? (
                      <Button onClick={stopMedia}>Pause</Button>
                    ) : m.installed ? (
                      <>
                        <Button
                          variant="ghost"
                          disabled={!!job}
                          aria-label={`Remove ${about.name}`}
                          onClick={() =>
                            void removeMedia(kind, m.id)
                              .catch((e) => setProblem(errorMessage(e)))
                              .finally(() => setRevision((r) => r + 1))
                          }
                        >
                          Remove
                        </Button>
                        {using?.id !== m.id && (
                          <Button
                            variant="primary"
                            icon="check"
                            aria-label={`Use ${about.name}`}
                            onClick={() => chooseLocal(kind, m.id)}
                          >
                            Use
                          </Button>
                        )}
                      </>
                    ) : (
                      <Button
                        icon="download"
                        disabled={!!job}
                        aria-label={`Download ${about.name}`}
                        onClick={() => void downloadMedia(m.id)}
                      >
                        {m.left < m.mb * 0.98 ? "Continue" : "Download"}
                      </Button>
                    )}
                  </div>
                </div>
                {mine && <Progress percent={percent} label={`${gb(m.left)} left`} />}
                {error?.model === m.id && (
                  <p role="alert" className="mt-2 text-[13px] text-danger">
                    {error.text}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        {models.length > 0 && !using && (
          <p className="mt-4 text-xs text-ink-3">
            Download a model, then press Use to make your first {what} here. The first download also fetches a 50 MB
            helper program.
          </p>
        )}
      </Card>
    </>
  );
}

function Create({ kind, model }: { kind: MediaKind; model: string }) {
  const { job, error, results } = useMedia();
  const [prompt, setPrompt] = useState(results[kind]?.prompt ?? "");
  const [status, setStatus] = useState("");
  const making = job?.op === "generate";
  const seconds = useSeconds(making ? job.startedAt : undefined);
  const made = results[kind];
  const image = kind === "image";
  async function save() {
    if (!made) return;
    try {
      if (await saveMedia(made.blob, image ? "png" : "webm")) setStatus("Saved");
    } catch (e) {
      setStatus(errorMessage(e));
    }
  }
  return (
    <Card>
      <CardHeader
        title={image ? "Create an image" : "Create a video"}
        hint={`Made on your Mac with ${ABOUT[model]?.name ?? model}.`}
      />
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setStatus("");
          void generateMedia(kind, model, prompt);
        }}
      >
        <Field label={image ? "What should it show?" : "What should happen?"}>
          <textarea
            className="input min-h-20"
            rows={3}
            maxLength={600}
            placeholder={
              image ? "A red fox reading in a sunny library, watercolor" : "Waves rolling onto a beach at sunset"
            }
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" icon={image ? "spark" : "play"} type="submit" disabled={!!job || !prompt.trim()}>
            {making ? "Making it…" : image ? "Create image" : "Create video"}
          </Button>
          {making && (
            <>
              <Button type="button" onClick={stopMedia}>
                Stop
              </Button>
              <span role="status" className="text-[13px] tabular-nums text-ink-3">
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
              </span>
            </>
          )}
        </div>
      </form>
      {error?.model === model && !making && (
        <p role="alert" className="mt-3 text-[13px] text-danger">
          {error.text}
        </p>
      )}
      {made && (
        <div className="mt-5 space-y-3 border-t border-border pt-5">
          {image ? (
            <img src={made.url} alt={made.prompt} className="mx-auto max-h-96 rounded-lg" />
          ) : (
            <video src={made.url} controls loop autoPlay muted className="mx-auto max-h-96 rounded-lg" />
          )}
          <div className="flex items-center gap-3">
            <Button icon="download" onClick={() => void save()}>
              Save {image ? "image" : "video"}
            </Button>
            <p role="status" className="text-[13px] text-ink-2">
              {status}
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}

function useSeconds(since?: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since]);
  return since ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
}
