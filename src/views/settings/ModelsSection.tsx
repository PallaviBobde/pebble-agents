import { useSearchParams } from "react-router-dom";
import { isDesktop } from "@/lib/platform";
import { useSettings } from "@/stores/settings";
import { CloudImage } from "./CloudImage";
import { VideoModels } from "./VideoModels";
import { CloudChat } from "./models/CloudChat";
import { LocalModels } from "./models/LocalModels";
import { useTask } from "./models/useTask";
import { VoiceSetup } from "./models/VoiceSetup";

const sections = [
  ["local", "Local"],
  ["cloud", "Cloud chat"],
  ["images", "Images"],
  ["video", "Video"],
  ["voice", "Voice"],
] as const;
type Section = (typeof sections)[number][0];

export function ModelsSection() {
  const [params, setParams] = useSearchParams();
  const section = sections.find(([id]) => id === params.get("section"))?.[0] ?? (isDesktop() ? "local" : "cloud");
  function select(id: Section) {
    const next = new URLSearchParams(params);
    next.set("section", id);
    setParams(next, { replace: true });
  }

  const { provider, runtime } = useSettings();
  const task = useTask();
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
          {task.busy && (
            <span role="status" className="text-brand-2">
              {task.busy}…
            </span>
          )}
        </div>
      )}
      <div {...panel("local")} className="space-y-4">
        <LocalModels active={section === "local"} task={task} onUseCloud={() => select("cloud")} />
      </div>
      <div {...panel("cloud")}>
        <CloudChat task={task} />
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
        <VoiceSetup />
      </div>
    </div>
  );
}
