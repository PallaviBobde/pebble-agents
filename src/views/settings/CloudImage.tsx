import { useState } from "react";
import { Card, CardHeader, Button, Field, Badge } from "@/components/ui";
import { freeBase } from "@/lib/models/library";
import { saveMedia } from "@/lib/platform/saveFile";

export function CloudImage() {
  const [prompt, setPrompt] = useState("");
  const [key, setKey] = useState("");
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  async function generate() {
    setBusy(true);
    setStatus("");
    setError("");
    try {
      const response = await fetch(freeBase + "/chat/completions", {
        method: "POST",
        redirect: "error",
        headers: { Authorization: "Bearer " + key.trim(), "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "google/gemini-3.1-flash-image",
          modalities: ["image", "text"],
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!response.ok) throw Error("Image request failed (HTTP " + response.status + "). Check your key and credits.");
      const data = await response.json();
      const url = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
      if (typeof url !== "string" || !/^data:image\/(png|jpeg|webp);base64,/.test(url))
        throw Error("No supported image returned.");
      setImage(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setError("");
    setStatus("");
    try {
      const type = image.slice(11, image.indexOf(";")) as "png" | "jpeg" | "webp";
      const bytes = Uint8Array.from(atob(image.split(",")[1]), (c) => c.charCodeAt(0));
      if (await saveMedia(new Blob([bytes], { type: "image/" + type }), type)) setStatus("Saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <Card>
      <CardHeader
        title="Create an image"
        action={<Badge>Cloud</Badge>}
        hint="Google Gemini 3.1 Flash Image via OpenRouter. Your prompt goes to the provider and charges apply."
      />
      <div className="space-y-4">
        <Field label="Image prompt">
          <textarea
            className="input min-h-24"
            rows={4}
            placeholder="Describe the subject, style and lighting"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
        </Field>
        <Field label="OpenRouter image key">
          <input
            className="input"
            type="password"
            autoComplete="off"
            placeholder="Enter a key for this panel"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </Field>
        <Button
          variant="primary"
          icon="spark"
          disabled={busy || !prompt.trim() || !key.trim()}
          onClick={() => void generate()}
        >
          {busy ? "Generating…" : "Generate paid image"}
        </Button>
        {error && (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        )}
        {image && (
          <div className="space-y-3 border-t border-border pt-4">
            <img src={image} alt="Generated image" className="mx-auto max-h-80 rounded-lg" />
            <div className="flex items-center gap-3">
              <Button icon="download" onClick={() => void save()}>
                Save image
              </Button>
              <p role="status" className="text-[13px] text-success">
                {status}
              </p>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
