import { Link, useSearchParams } from "react-router-dom";
import { Icon } from "@/components/Icon";
import { Pills, Tabs } from "@/components/ui";
import { isDesktop } from "@/lib/platform";
import { useSettings } from "@/stores/settings";
import { CloudImage } from "./CloudImage";
import { VideoModels } from "./VideoModels";
import { CloudChat } from "./models/CloudChat";
import { LocalMedia } from "./models/LocalMedia";
import { LocalModels } from "./models/LocalModels";
import { LocalVoice } from "./models/LocalVoice";
import { useTask } from "./models/useTask";
import { VoiceSetup } from "./models/VoiceSetup";

const PLACES = [
  { id: "local", label: "Local", icon: "monitor" },
  { id: "cloud", label: "Cloud", icon: "plug" },
] as const;
const KINDS = [
  { id: "chat", label: "Chat", icon: "message" },
  { id: "images", label: "Images", icon: "image" },
  { id: "video", label: "Video", icon: "video" },
  { id: "voice", label: "Voice", icon: "mic" },
] as const;
type Place = (typeof PLACES)[number]["id"];
type Kind = (typeof KINDS)[number]["id"];

/** First where a model runs, then what it makes. Local never asks for a key; Cloud never offers a download. */
export function ModelsSection() {
  const [params, setParams] = useSearchParams();
  const section = params.get("section");
  // Links from before the split say section=local or section=cloud for chat.
  const legacy = PLACES.find((p) => p.id === section)?.id;
  const place: Place =
    legacy ?? PLACES.find((p) => p.id === params.get("where"))?.id ?? (isDesktop() ? "local" : "cloud");
  const kind: Kind = KINDS.find((k) => k.id === section)?.id ?? "chat";
  function select(where: Place, what: Kind) {
    const next = new URLSearchParams(params);
    next.set("where", where);
    next.set("section", what);
    setParams(next, { replace: true });
  }

  const { provider, runtime } = useSettings();
  const task = useTask();
  const connection =
    runtime === "library"
      ? provider?.model
      : { "claude-code": "Claude Code", codex: "ChatGPT (Codex)", api: "Claude API" }[runtime];
  const local = place === "local";
  const shown = (p: Place, k: Kind) => p === place && k === kind;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Pills label="Where models run" options={PLACES} value={place} onChange={(p) => select(p, kind)} />
        <p className="text-[13px] text-ink-3">
          {local ? "Free and private. Runs on this Mac." : "Runs on a company’s computers. Needs an account or a key."}
        </p>
      </div>
      <Tabs
        tabs={[...KINDS]}
        value={kind}
        onChange={(k) => select(place, k)}
        className="border-b border-border pb-px"
      />

      {kind === "chat" && (
        <p className="flex flex-wrap gap-x-3 text-[13px] text-ink-2">
          <span className="min-w-0 break-all">
            Your assistants use <strong className="text-ink">{connection ?? "no model yet"}</strong>
          </span>
          {task.busy && (
            <span role="status" className="text-brand-2">
              {task.busy}…
            </span>
          )}
        </p>
      )}
      <div hidden={!shown("local", "chat")} className="space-y-4">
        <LocalModels active={shown("local", "chat")} task={task} onUseCloud={() => select("cloud", "chat")} />
      </div>
      <div hidden={!shown("cloud", "chat")} className="space-y-4">
        <Link to="/settings" className="card flex items-center gap-3 p-4 hover:border-brand/60">
          <Icon name="plug" size={18} className="shrink-0 text-brand" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Claude or ChatGPT account</span>
            <span className="block text-[13px] text-ink-3">Sign in with a plan you already have.</span>
          </span>
          <Icon name="chevron" size={14} className="text-ink-3" />
        </Link>
        <CloudChat task={task} />
      </div>
      {kind === "chat" && (
        <p className="text-xs leading-relaxed text-ink-3">
          This is used for chats, phone messages and schedules. An assistant with its own connection keeps it. These
          models work with text and cannot see your screen.
        </p>
      )}
      <div hidden={!shown("local", "images")} className="space-y-4">
        <LocalMedia kind="image" active={shown("local", "images")} />
      </div>
      <div hidden={!shown("cloud", "images")}>
        <CloudImage />
      </div>
      <div hidden={!shown("local", "video")} className="space-y-4">
        <LocalMedia kind="video" active={shown("local", "video")} />
      </div>
      <div hidden={!shown("cloud", "video")}>
        <VideoModels />
      </div>
      <div hidden={!shown("local", "voice")}>
        <LocalVoice active={shown("local", "voice")} task={task} />
      </div>
      <div hidden={!shown("cloud", "voice")}>
        <VoiceSetup />
      </div>
    </div>
  );
}
