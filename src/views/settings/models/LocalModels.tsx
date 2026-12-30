import { useEffect, useState } from "react";
import { Badge, Button, Card, CardHeader, Toggle } from "@/components/ui";
import { activateLocal, benchmark, library, maintainLibrary, type Library } from "@/lib/models/library";
import { isDesktop, openExternal } from "@/lib/platform";
import { useSettings } from "@/stores/settings";
import { Performance } from "../Performance";
import type { Task } from "./useTask";

const skills: Record<string, [string, string]> = {
  "llama3.2": ["Writing", "Meta · Drafts, summaries and short conversations"],
  qwen3: ["Reasoning", "Qwen · Multilingual questions and planning"],
  "qwen2.5-coder": ["Code", "Qwen · Explain, generate and fix code"],
};

/** Models that run on this Mac through Ollama: install, check, benchmark, pick. */
export function LocalModels({ active, task, onUseCloud }: { active: boolean; task: Task; onUseCloud: () => void }) {
  const { provider, runtime, cleanup, lastUsed, checkedModels, autoRoute } = useSettings();
  const { busy, error } = task;
  const [scores, setScores] = useState<Record<string, Awaited<ReturnType<typeof benchmark>>>>({});
  const [info, setInfo] = useState<Library>();
  const [filter, setFilter] = useState("All");
  const [localError, setLocalError] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((r) => r + 1);
  const run = (at: string, label: string, work: () => Promise<void>) => task.run(at, label, work).finally(refresh);
  const showLocal = active && isDesktop();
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
  const groups = ["All", ...new Set(info?.models.map((m) => skills[m.id.split(":")[0]][0]))];
  const currentFilter = groups.includes(filter) ? filter : "All";

  return (
    <>
      <Card>
        <CardHeader
          title="On this Mac"
          hint={
            info
              ? `${info.ram} GiB memory · ${Math.floor(info.free / 1000)} GB free · Only models that fit your Mac are shown.`
              : isDesktop()
                ? localError || "Checking memory and storage…"
                : "Local models require the Pebble Agents desktop app on an Apple silicon Mac."
          }
          action={
            isDesktop() ? (
              <Button className="h-8 px-3 text-xs" disabled={!!busy} onClick={refresh}>
                Refresh
              </Button>
            ) : (
              <Button onClick={onUseCloud}>Use cloud chat</Button>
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
                                {tested === undefined ? "Untested" : tested ? "Tool check passed" : "Tool check failed"}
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
                  Pebble Agents checks a tool call before switching models and releases memory after each request.
                  Benchmarks check arithmetic, word extraction and Python. Speed includes loading.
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
            description="Check now and daily while Pebble Agents is open. Keep the selected model and your shared Ollama library."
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
    </>
  );
}
