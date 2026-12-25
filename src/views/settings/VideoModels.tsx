import { useState } from "react";
import { Button, Card, CardHeader, Field, Badge } from "@/components/ui";
import { saveVideo } from "@/lib/platform/saveFile";
import { freeBase } from "@/lib/models/library";

export function VideoModels() {
  const [model, setModel] = useState("bytedance/seedance-2.0");
  const [prompt, setPrompt] = useState("");
  const [key, setKey] = useState("");
  const [id, setId] = useState(() => sessionStorage.getItem("videoJob") ?? "");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  async function download() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch(freeBase + "/videos/" + encodeURIComponent(id) + "/content?index=0", {
        headers: { Authorization: "Bearer " + key.trim() },
      });
      if (!res.ok) throw Error("Video download failed. Check the key and try again.");
      setStatus((await saveVideo(await res.blob())) ? "Saved" : "Completed");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch(freeBase + "/videos" + (id ? "/" + encodeURIComponent(id) : ""), {
        method: id ? "GET" : "POST",
        redirect: "error",
        headers: { Authorization: "Bearer " + key.trim(), "Content-Type": "application/json" },
        body: id
          ? undefined
          : JSON.stringify({
              model,
              prompt,
              duration: 4,
              resolution: "720p",
              aspect_ratio: "16:9",
              generate_audio: false,
            }),
      });
      if (!res.ok)
        throw Error("OpenRouter returned HTTP " + res.status + ". Check your key, credits and model access.");
      const job = await res.json();
      if (!job.id) throw Error("Missing video job ID.");
      setId(job.id);
      sessionStorage.setItem("videoJob", job.id);
      setStatus(job.status ?? "Submitted");
      setComplete(job.status === "completed");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <CardHeader
        title="Create a video"
        action={<Badge>Cloud</Badge>}
        hint="One 4-second silent clip at 720p. Your prompt goes to the selected provider. OpenRouter charges separately for video."
      />
      <div className="space-y-4">
        {!id && (
          <>
            <Field label="Video model">
              <select className="input" value={model} onChange={(e) => setModel(e.target.value)}>
                <option value="bytedance/seedance-2.0">ByteDance · Seedance 2.0</option>
                <option value="google/veo-3.1">Google · Veo 3.1</option>
                <option value="alibaba/wan-2.7">Alibaba · Wan 2.7</option>
              </select>
            </Field>
            <Field label="Scene">
              <textarea
                className="input min-h-24"
                rows={4}
                placeholder="Describe the scene, movement and camera angle"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
            </Field>
          </>
        )}
        {id && (
          <div className="rounded-xl bg-surface-2 p-4">
            <p role="status" className="text-sm font-medium">
              {status
                ? complete
                  ? status === "Saved"
                    ? "Video saved"
                    : "Your video is ready"
                  : "Video status · " + status
                : "Enter your key to resume this video job."}
            </p>
            <p className="mt-1 break-all font-mono text-xs text-ink-3">Job {id}</p>
          </div>
        )}
        <Field label="OpenRouter key for video">
          <input
            className="input"
            type="password"
            placeholder="Enter a key for this panel"
            autoComplete="off"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          {complete ? (
            <Button variant="primary" icon="download" disabled={busy || !key.trim()} onClick={() => void download()}>
              {busy ? "Downloading…" : "Save MP4"}
            </Button>
          ) : (
            <Button
              variant="primary"
              icon="play"
              disabled={busy || !key.trim() || (!id && !prompt.trim())}
              onClick={() => void submit()}
            >
              {busy ? "Working…" : id ? "Check video status" : "Generate paid video"}
            </Button>
          )}
          {id && (
            <Button
              disabled={busy}
              onClick={() => {
                sessionStorage.removeItem("videoJob");
                setId("");
                setError("");
                setComplete(false);
                setStatus("");
              }}
            >
              Clear job (doesn’t cancel)
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}
      </div>
    </Card>
  );
}
