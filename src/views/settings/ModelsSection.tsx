import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Badge, Button, Card, CardHeader, Field, Toggle } from "@/components/ui";
import { Performance } from "./Performance";
import { CloudImage } from "./CloudImage";
import {
  benchmark,
  activateLocal,
  completeModel,
  freeBase,
  library,
  maintainLibrary,
  type Library,
} from "@/lib/modelLibrary";
import { isDesktop, openExternal } from "@/lib/platform";
import { useSettings } from "@/stores/settings";
import { VideoModels } from "./VideoModels";

const sections = [
  ["local", "Local"],
  ["cloud", "Cloud chat"],
  ["images", "Images"],
  ["video", "Video"],
  ["voice", "Voice"],
] as const;
type Section = (typeof sections)[number][0];

const skills: Record<string, [string, string]> = {
  "llama3.2": ["Writing", "Meta · Drafts, summaries and short conversations"],
  qwen3: ["Reasoning", "Qwen · Multilingual questions and planning"],
  "qwen2.5-coder": ["Code", "Qwen · Explain, generate and fix code"],
};

export function ModelsSection() {
  const [params, setParams] = useSearchParams();
  const section = sections.find(([id]) => id === params.get("section"))?.[0] ?? (isDesktop() ? "local" : "cloud");
  function select(id: Section) {
    const next = new URLSearchParams(params);
    next.set("section", id);
    setParams(next, { replace: true });
  }

  const { provider, runtime, cleanup, lastUsed, checkedModels, autoRoute, voiceKey } = useSettings();
  const [voice, setVoice] = useState("");
  const [scores, setScores] = useState<Record<string, Awaited<ReturnType<typeof benchmark>>>>({});
  const cloud = provider?.kind === "cloud" ? provider : undefined;
  const [base, setBase] = useState(cloud?.base ?? freeBase);
  const [model, setModel] = useState(cloud?.model ?? "openrouter/free");
  const [key, setKey] = useState(cloud?.key ?? "");
  const [info, setInfo] = useState<Library>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<{ at: string; text: string }>();
  const [filter, setFilter] = useState("All");
  const [localError, setLocalError] = useState("");
  const [revision, setRevision] = useState(0);
  const showLocal = section === "local" && isDesktop();
  useEffect(() => {
    if (!showLocal) return;
    let current = true;
    void library().then(
      (data) => {
        if (current) {
          setInfo(data);
          setLocalError("");
        }
      },
      (e) => {
        if (current) {
          setInfo(undefined);
          setLocalError(String(e));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [showLocal, revision]);
  async function run(at: string, label: string, work: () => Promise<void>) {
    setBusy(label);
    setError(undefined);
    try {
      await work();
    } catch (e) {
      setError({ at, text: e instanceof Error ? e.message : String(e) });
    } finally {
      if (at !== "cloud") setRevision((r) => r + 1);
      setBusy("");
    }
  }
  const groups = ["All", ...new Set(info?.models.map((m) => skills[m.id.split(":")[0]][0]))];
  const currentFilter = groups.includes(filter) ? filter : "All";
  const connection =
    runtime === "library"
      ? provider?.model
      : { "claude-code": "Claude Code", codex: "Codex CLI", api: "Claude API" }[runtime];
  const panel = (id: Section) => ({
    role: "tabpanel",
    id: "model-panel-" + id,
    "aria-labelledby": "model-tab-" + id,
    hidden: section !== id,
  });
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Model tools" className="flex gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1">
        {sections.map(([id, label], index) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={"model-tab-" + id}
            aria-selected={section === id}
            aria-controls={"model-panel-" + id}
            tabIndex={section === id ? 0 : -1}
            onClick={() => select(id)}
            onKeyDown={(event) => {
              const last = sections.length - 1;
              const pos = {
                Home: 0,
                End: last,
                ArrowLeft: index ? index - 1 : last,
                ArrowRight: index === last ? 0 : index + 1,
              }[event.key];
              if (pos === undefined) return;
              event.preventDefault();
              select(sections[pos][0]);
              document.getElementById("model-tab-" + sections[pos][0])?.focus();
            }}
            className="h-9 min-w-fit flex-1 rounded-lg px-2 text-[13px] font-medium text-ink-2 hover:text-ink aria-selected:bg-surface aria-selected:text-ink aria-selected:shadow-sm"
          >
            {label}
          </button>
        ))}
      </div>

      {(section === "cloud" || section === "local") && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span className="min-w-0 break-all text-ink-2">
            Workspace default <strong className="ml-1 text-ink">{connection ?? "Choose a model"}</strong>
          </span>
          {busy && (
            <span role="status" className="text-brand-2">
              {busy}…
            </span>
          )}
        </div>
      )}
      <div {...panel("local")} className="space-y-4">
        <Card>
          <CardHeader
            title="On this Mac"
            hint={
              info
                ? `${info.ram} GiB memory · ${Math.floor(info.free / 1000)} GB free · Only models that fit your Mac are shown.`
                : isDesktop()
                  ? localError || "Checking memory and storage…"
                  : "Local models require the Forge desktop app on an Apple silicon Mac."
            }
            action={
              isDesktop() ? (
                <Button className="h-8 px-3 text-xs" disabled={!!busy} onClick={() => setRevision((r) => r + 1)}>
                  Refresh
                </Button>
              ) : (
                <Button onClick={() => select("cloud")}>Use cloud chat</Button>
              )
            }
          />
          {info && (
            <div className="space-y-4">
              {!info.ready && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2 p-3">
                  <p className="text-[13px] text-ink-2">Install Ollama, then refresh this list.</p>
                  <Button
                    variant="primary"
                    icon="external"
                    onClick={() => void openExternal("https://ollama.com/download/mac")}
                  >
                    Get Ollama
                  </Button>
                </div>
              )}
              {!info.models.length ? (
                <p className="text-sm">No models fit right now. Try freeing disk space or using cloud chat.</p>
              ) : (
                <>
                  <div role="group" aria-label="Filter by skill" className="flex flex-wrap gap-2">
                    {groups.map((g) => (
                      <Button
                        key={g}
                        disabled={!!busy}
                        className="h-8 rounded-full px-3 text-xs"
                        variant={currentFilter === g ? "primary" : "outline"}
                        aria-pressed={currentFilter === g}
                        onClick={() => setFilter(g)}
                      >
                        {g}
                      </Button>
                    ))}
                  </div>
                  {info.models
                    .filter((m) => currentFilter === "All" || skills[m.id.split(":")[0]][0] === currentFilter)
                    .map((m) => {
                      const [group, desc] = skills[m.id.split(":")[0]];
                      const selected =
                        m.installed && runtime === "library" && provider?.kind === "local" && provider.model === m.id;
                      const tested = m.installed ? checkedModels?.[m.id] : undefined;
                      const score = scores[m.id];
                      return (
                        <div key={m.id} className="space-y-2 border-t border-border pt-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                                {m.id}
                                <Badge>{group}</Badge>
                                {selected && <Badge tone="success">Active</Badge>}
                              </div>
                              <p className="my-1 text-[13px] text-ink-2">{desc}</p>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
                                <button
                                  className="underline underline-offset-2 hover:text-ink"
                                  onClick={() => void openExternal("https://ollama.com/library/" + m.id)}
                                >
                                  Ollama registry ↗
                                </button>
                                <span>
                                  ~{m.mb / 1000} GB{m.installed ? " · Installed" : ""}
                                </span>
                                <span className={tested === undefined ? "" : tested ? "text-success" : "text-warn"}>
                                  {tested === undefined
                                    ? "Untested"
                                    : tested
                                      ? "Tool check passed"
                                      : "Tool check failed"}
                                </span>
                                {lastUsed?.[m.id] && (
                                  <span>Last used {new Date(lastUsed[m.id]).toLocaleDateString()}</span>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {m.installed && (
                                <Button
                                  className="h-9 px-3 text-[13px]"
                                  icon="chart"
                                  disabled={!!busy || !info.ready}
                                  onClick={() =>
                                    void run(m.id, "Benchmarking " + m.id, async () => {
                                      const result = await benchmark(m.id);
                                      setScores((old) => ({ ...old, [m.id]: result }));
                                    })
                                  }
                                >
                                  Benchmark
                                </Button>
                              )}
                              {!selected && (
                                <Button
                                  className="h-9 px-3 text-[13px]"
                                  icon={m.installed ? "check" : "download"}
                                  variant={m.installed ? "primary" : "outline"}
                                  disabled={!!busy || !info.ready}
                                  onClick={() =>
                                    void run(m.id, (m.installed ? "Testing " : "Downloading and testing ") + m.id, () =>
                                      activateLocal(m.id, !m.installed),
                                    )
                                  }
                                >
                                  {m.installed ? "Test & use" : "Download & use"}
                                </Button>
                              )}
                            </div>
                          </div>
                          {score && (
                            <p role="status" className="rounded-lg bg-surface-2 px-3 py-2 text-[13px]">
                              {score.correct} of 3 correct · {score.seconds.toFixed(1)} s · {score.tps.toFixed(1)}{" "}
                              tokens/s
                            </p>
                          )}
                          {error?.at === m.id && (
                            <p role="alert" className="text-[13px] text-danger">
                              {error.text}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  <p className="text-xs leading-relaxed text-ink-3">
                    Forge checks a tool call before switching models and releases memory after each request. Benchmarks
                    check arithmetic, word extraction and Python. Speed includes loading.
                  </p>
                </>
              )}
            </div>
          )}
        </Card>
        {showLocal && info && <Performance total={info.ram} />}
        {info && (
          <Card className="space-y-4">
            <Toggle
              label="Choose a local model by task"
              checked={!!autoRoute}
              onChange={(autoRoute) => useSettings.setState({ autoRoute })}
              description="Match keywords to tested models on your Mac for code, reasoning or writing. Other requests use your selected local model."
            />
            <Toggle
              checked={!!cleanup}
              disabled={!!busy}
              label="Remove unused downloads after 30 days"
              description="Check now and daily while Forge is open. Keep the selected model and your shared Ollama library."
              onChange={(on) => {
                useSettings.setState({ cleanup: on });
                if (on) void run("cleanup", "Checking unused models", maintainLibrary);
              }}
            />
            {error?.at === "cleanup" && (
              <p role="alert" className="text-sm text-danger">
                {error.text}
              </p>
            )}
          </Card>
        )}
      </div>
      <div {...panel("cloud")}>
        <Card>
          <CardHeader
            title="Cloud chat"
            hint="Use an OpenAI-compatible Chat Completions provider. It receives your chat, relevant knowledge and tool output."
          />
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 p-3">
              <div>
                <p className="text-sm font-medium">OpenRouter free</p>
                <p className="text-xs text-ink-3">Requires a key. Usage limits apply.</p>
              </div>
              <Button
                className="h-9 px-3 text-[13px]"
                disabled={!!busy || (base === freeBase && model === "openrouter/free")}
                onClick={() => {
                  if (base !== freeBase) setKey("");
                  setBase(freeBase);
                  setModel("openrouter/free");
                  setError(undefined);
                }}
              >
                {base === freeBase && model === "openrouter/free" ? "Preset selected" : "Use free preset"}
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="API base URL">
                <input
                  type="url"
                  className="input"
                  value={base}
                  onChange={(e) => {
                    setBase(e.target.value);
                    setKey("");
                    setError(undefined);
                  }}
                />
              </Field>
              <Field label="Model ID">
                <input
                  className="input"
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    setError(undefined);
                  }}
                />
              </Field>
            </div>
            <Field label="Provider key" hint="Stored on this device and excluded from backups.">
              <input
                type="password"
                autoComplete="off"
                className="input"
                value={key}
                onChange={(e) => {
                  setKey(e.target.value);
                  setError(undefined);
                }}
              />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                disabled={!!busy || !base.trim() || !model.trim() || (base.trim() === freeBase && !key.trim())}
                onClick={() =>
                  void run("cloud", "Testing cloud connection", async () => {
                    const next = { kind: "cloud" as const, base: base.trim(), model: model.trim(), key: key.trim() };
                    await completeModel(next, "Reply briefly.", [{ role: "user", content: "Reply OK." }], []);
                    useSettings.setState({ provider: next, runtime: "library" });
                  })
                }
              >
                Test & use cloud model
              </Button>
              <p className="text-xs text-ink-3">Paid models may charge for this test and replies.</p>
            </div>
            {error?.at === "cloud" && (
              <p role="alert" className="text-[13px] text-danger">
                {error.text}
              </p>
            )}
            {runtime === "library" &&
              cloud &&
              cloud.base === base.trim() &&
              cloud.model === model.trim() &&
              cloud.key === key.trim() && (
                <p role="status" className="break-all text-[13px] text-success">
                  Using {cloud.model} for workspace chat.
                </p>
              )}
          </div>
        </Card>
      </div>
      {(section === "local" || section === "cloud") && (
        <p className="text-xs leading-relaxed text-ink-3">
          The default applies to chat, paired messages and schedules. Assistants with a fixed connection keep it.
          Library models support text and approved tools. They cannot see screenshots.
        </p>
      )}
      <div {...panel("images")}>
        <CloudImage />
      </div>
      <div {...panel("video")}>
        <VideoModels />
      </div>
      <div {...panel("voice")}>
        <Card>
          <CardHeader
            title="Voice requests"
            hint="Send voice notes to a paired Discord or Telegram bot. Groq Whisper transcribes the audio in the cloud. You approve the transcript before Forge acts."
            action={voiceKey && <Badge tone="success">Enabled</Badge>}
          />
          {voiceKey ? (
            <Button onClick={() => useSettings.setState({ voiceKey: undefined })}>Disable voice and remove key</Button>
          ) : (
            <div className="space-y-3">
              <Field label="Groq API key" hint="Stored on this device. Groq usage limits or charges may apply.">
                <input
                  className="input"
                  aria-label="Groq API key"
                  type="password"
                  autoComplete="off"
                  placeholder="Enter your key"
                  value={voice}
                  onChange={(e) => setVoice(e.target.value)}
                />
              </Field>
              <Button
                variant="primary"
                disabled={!voice.trim()}
                onClick={() => {
                  useSettings.setState({ voiceKey: voice.trim() });
                  setVoice("");
                }}
              >
                Enable voice
              </Button>
            </div>
          )}
          <p className="mt-4 border-t border-border pt-4 text-[13px] text-ink-2">
            Pair a bot and turn on remote control in{" "}
            <Link className="text-brand underline underline-offset-2" to="/remote">
              Remote
            </Link>
            . Send a single voice note without a caption.
          </p>
        </Card>
      </div>
    </div>
  );
}
