import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, CardHeader, Progress } from "@/components/ui";
import { downloadVoice, downloadedVoices, transcribe, VOICE_MODELS } from "@/lib/models/localVoice";
import { chooseLocal } from "@/lib/models/media";
import { errorMessage } from "@/lib/shared/runError";
import { useSettings } from "@/stores/settings";
import type { Task } from "./useTask";

/** Whisper on this Mac: turns voice notes into text without sending them anywhere. */
export function LocalVoice({ active, task }: { active: boolean; task: Task }) {
  const chosen = useSettings((s) => s.localMedia?.voice);
  const [have, setHave] = useState<string[]>([]);
  const [loading, setLoading] = useState<{ id: string; percent: number }>();
  const [heard, setHeard] = useState("");
  const [trying, setTrying] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (active) void downloadedVoices().then((ids) => setHave((old) => [...new Set([...old, ...ids])]));
  }, [active]);
  const ready = (id: string) => have.includes(id) || chosen === id;
  return (
    <Card>
      <CardHeader
        title="Voice models for your Mac"
        hint="Send a voice note from your phone and Pebble Agents writes down what you said, on this Mac. You check the words before anything happens."
      />
      <ul className="divide-y divide-border">
        {VOICE_MODELS.map((m) => (
          <li key={m.id} className="py-4 first:pt-0">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1 basis-60">
                <h3 className="flex items-center gap-2 text-sm font-medium">
                  {m.name}
                  {chosen === m.id && <Badge tone="success">In use</Badge>}
                </h3>
                <p className="mt-1 text-[13px] text-ink-2">{m.note}</p>
                <p className="mt-1 text-xs text-ink-3">
                  {ready(m.id) ? "Downloaded · " : ""}
                  {m.mb} MB
                </p>
              </div>
              {chosen === m.id ? (
                <Button variant="ghost" onClick={() => chooseLocal("voice", undefined)}>
                  Stop using
                </Button>
              ) : ready(m.id) ? (
                <Button
                  variant="primary"
                  icon="check"
                  aria-label={`Use ${m.name}`}
                  onClick={() => chooseLocal("voice", m.id)}
                >
                  Use
                </Button>
              ) : (
                <Button
                  icon="download"
                  disabled={!!task.busy}
                  aria-label={`Download ${m.name}`}
                  onClick={() => {
                    setLoading({ id: m.id, percent: 0 });
                    void task
                      .run(m.id, `Downloading ${m.name}`, async () => {
                        await downloadVoice(m.id, (percent) => setLoading({ id: m.id, percent }));
                        setHave((old) => [...old, m.id]);
                      })
                      .finally(() => setLoading(undefined));
                  }}
                >
                  {loading?.id === m.id ? "Downloading…" : "Download"}
                </Button>
              )}
            </div>
            {loading?.id === m.id && <Progress percent={loading.percent} label={`${loading.percent}%`} />}
            {task.error?.at === m.id && (
              <p role="alert" className="mt-2 text-[13px] text-danger">
                {task.error.text}
              </p>
            )}
          </li>
        ))}
      </ul>
      {chosen && (
        <div className="border-t border-border pt-4">
          <input
            ref={file}
            type="file"
            accept="audio/*"
            hidden
            onChange={(e) => {
              const picked = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!picked) return;
              setTrying(true);
              setHeard("");
              void picked
                .arrayBuffer()
                .then((audio) => transcribe(chosen, audio))
                .then(
                  (text) => setHeard(`“${text}”`),
                  (err) => setHeard(errorMessage(err)),
                )
                .finally(() => setTrying(false));
            }}
          />
          <Button icon="mic" disabled={trying} onClick={() => file.current?.click()}>
            {trying ? "Listening…" : "Try it with a recording"}
          </Button>
          {heard && (
            <p role="status" className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-sm">
              {heard}
            </p>
          )}
        </div>
      )}
      <PhoneHint />
    </Card>
  );
}

/** Where voice notes come from, for both voice panels. */
export function PhoneHint() {
  return (
    <p className="mt-4 border-t border-border pt-4 text-[13px] text-ink-2">
      To talk from your phone, pair a bot and turn on Remote control in{" "}
      <Link className="text-brand underline underline-offset-2" to="/remote">
        Phone access
      </Link>
      . Then send one voice note on its own.
    </p>
  );
}
