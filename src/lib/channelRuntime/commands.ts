/**
 * Owner slash-commands. Each command is one entry in COMMANDS; adding or
 * removing a command touches nothing else (update HELP to match).
 */
import type { Channel } from "@/types/domain";
import type { ChannelRef } from "@/lib/security/approval";
import { invoke } from "@/lib/platform";
import { errorMessage } from "@/lib/shared/runError";
import { sendImageToChannel } from "@/lib/tools";
import { useConversations } from "@/stores/conversations";
import { useSettings } from "@/stores/settings";
import { settleWhere, trustKey, pendingActions } from "./approvals";
import { removeOwner } from "./pairing";
import { abortChat, stillPaired } from "./runs";
import { chatKeyOf, isPack, quiet, rt, sendText, type Host, type InboundMessage } from "./send";
import { isRestricted, runtimeFor } from "@/lib/security/agentPermissions";

export const HELP = [
  "Just message me what you need — I'll do it and report back.",
  "In a pack, start with @Name to pick who answers.",
  "",
  "/pending — show approval requests waiting for you",
  "/status — what I'm doing, and whether remote control is on",
  "/stop — stop the current task",
  "/new — start a fresh conversation",
  "/live — three screenshots five seconds apart, /stop to cancel",
  "/screenshot — see your screen right now",
  '/lock — end an "Allow 15 min" window',
  "/unpair — disconnect this chat",
].join("\n");

export interface CommandContext {
  /** The agent or pack this bot fronts. */
  host: Host;
  channel: Channel;
  ref: ChannelRef;
  msg: InboundMessage;
  chatKey: string;
}

type Command = (c: CommandContext) => void | Promise<void>;

function remoteState({ host, channel, chatKey, ref }: CommandContext): string {
  const settings = useSettings.getState();
  const until = rt().trustUntil[trustKey(ref)] ?? 0;
  const busy = !!rt().busy[chatKey];
  const labels = {
    library: settings.provider?.model ?? "Model library",
    "claude-code": "Claude Code",
    api: "Claude API",
    codex: "Codex CLI",
  };
  const who = isPack(host)
    ? `${host.name} · ${host.agents.map((a) => `${a.name}${a.status === "paused" ? " (paused)" : ""}`).join(", ")}`
    : `${host.name} · ${labels[runtimeFor(host, settings.runtime)]}`;
  return [
    who,
    busy ? "Working on a task (/stop to cancel)" : "Idle",
    channel.remoteControl ? "Remote control: on — machine actions ask you first" : "Remote control: off — chat only",
    until > Date.now() ? `Trust window: until ${new Date(until).toLocaleTimeString()}` : "Trust window: off",
    `Keep Mac awake: ${settings.keepAwake ? "on" : "off"}`,
  ].join("\n");
}

const help: Command = ({ host, ref }) =>
  quiet(
    sendText(ref, `${host.name} — ${isPack(host) ? host.agents.map((a) => a.name).join(", ") : host.role}\n\n${HELP}`),
  );

const live = new Map<string, AbortController>();
async function sendFrames({ ref, host, chatKey }: CommandContext, controller: AbortController) {
  const allowed = () => {
    const current = stillPaired(host, ref);
    return (
      !controller.signal.aborted &&
      current &&
      (isPack(current) ? current.agents.length > 0 && !current.agents.some(isRestricted) : !isRestricted(current))
    );
  };
  try {
    if (!allowed()) {
      await sendText(ref, "Live screenshots require remote control and an unrestricted assistant.");
      return;
    }
    for (let i = 1; i <= 3; i++) {
      if (!allowed()) return;
      const shot = await invoke<{ path: string }>("screen_capture");
      if (!allowed()) return;
      await sendImageToChannel(ref, shot.path, "Live screen " + i + " of 3");
      if (i < 3) await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  } catch (e) {
    if (allowed()) quiet(sendText(ref, errorMessage(e)));
  } finally {
    if (live.get(chatKey) === controller) live.delete(chatKey);
  }
}

const COMMANDS: Record<string, Command> = {
  start: help,
  help,
  pending: ({ ref }) => quiet(sendText(ref, pendingActions(ref).join("\n") || "No approval requests waiting for you.")),
  status: (c) => quiet(sendText(c.ref, remoteState(c))),
  live: (c) => {
    if (live.has(c.chatKey)) return;
    const controller = new AbortController();
    live.set(c.chatKey, controller);
    void sendFrames(c, controller);
  },
  stop: ({ ref, chatKey }) => {
    const screen = live.get(chatKey);
    screen?.abort();
    live.delete(chatKey);
    if (screen) quiet(sendText(ref, "Screen updates stopped."));
    settleWhere((r) => chatKeyOf(r) === chatKey, "no");
    if (!abortChat(chatKey) && !screen) quiet(sendText(ref, "Nothing is running."));
  },
  new: ({ host, ref, msg, chatKey }) => {
    const origin = { kind: ref.kind, key: chatKey, from: msg.from };
    if (isPack(host)) useConversations.getState().newConversation("", origin, host.id);
    else useConversations.getState().newConversation(host.id, origin);
    quiet(sendText(ref, "Started a fresh conversation."));
  },
  lock: ({ ref, chatKey }) => {
    rt().setTrust(trustKey(ref), null);
    rt().setTrust(chatKey, null);
    quiet(sendText(ref, "🔒 Locked — every action asks you first again."));
  },
  unpair: ({ host, channel, ref, msg }) => {
    removeOwner(host.id, channel, msg.sender_id);
    rt().log(ref.key, "security", `${msg.from} unpaired`);
    quiet(sendText(ref, "Disconnected. Pair again from Forge any time."));
  },
  screenshot: async ({ channel, ref, host }) => {
    if (isPack(host) ? host.agents.length > 0 && host.agents.every(isRestricted) : isRestricted(host)) {
      quiet(sendText(ref, "This connection’s assistants do not have screen access."));
      return;
    }
    if (!channel.remoteControl) {
      quiet(sendText(ref, "Remote control is off for this bot — turn it on in Forge → Remote."));
      return;
    }
    // An owner asking for it directly is the approval.
    try {
      const shot = await invoke<{ path: string }>("screen_capture");
      await sendImageToChannel(ref, shot.path, "Your screen");
    } catch (e) {
      quiet(sendText(ref, `⚠️ ${errorMessage(e)}`));
    }
  },
};

/** The command a message invokes, if any (`/stop`, `/stop@bot`). */
export function commandFor(text: string): Command | undefined {
  const name = /^\/(\w+)(?:@\w+)?\b/.exec(text)?.[1]?.toLowerCase();
  return name && Object.prototype.hasOwnProperty.call(COMMANDS, name) ? COMMANDS[name] : undefined;
}
