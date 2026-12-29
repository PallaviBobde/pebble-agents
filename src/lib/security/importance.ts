/**
 * Which actions are worth interrupting someone's day for.
 *
 * Only a phone uses this: at the desk every action still opens its dialog.
 * "routine" looks at ordinary things and changes nothing that exists; "screen"
 * is asked about once per task. Anything not recognised here is important, so
 * a mistake in this file means one question too many, not one too few.
 */
export type Importance = "routine" | "screen";

/** What the phone is told about an action, in words that need no computer knowledge. */
export interface PhoneSummary {
  /** Completes "Scout wants to …". */
  wants: string;
  /** The assistant's own reason. Shown as its claim, never as fact. */
  why?: string;
  /** Left out: important, so always asked. */
  importance?: Importance;
  /** Could reach the internet (a web address can carry data out). */
  online?: boolean;
  /** Deletes, installs or runs with full rights: a trust window never covers it after outside content. */
  risky?: boolean;
}

const SECRETS =
  /id_(rsa|dsa|ecdsa|ed25519)|\.(pem|key|p12|pfx|kdbx|asc|gpg)\b|keychain|cookies|credential|passw|passcode|secret|wallet|seed.?phrase|recovery.?(code|phrase)|private.?key|api.?key|token|\blogin/i;
/** A hidden file or folder anywhere in the path ("." and ".." are not). */
const HIDDEN = /(^|[\s/=:~])\.(?!\.?(\/|\s|$))/;
const LIBRARY = /(^|[\s/])library(\/|\s|$)/i;

/** An everyday path: nothing hidden, no app data, nothing named like a secret. */
export const isOrdinary = (path: string) =>
  !SECRETS.test(path) && !HIDDEN.test(path) && !LIBRARY.test(path) && !path.split("/").includes("..");

const isTemporary = (path: string) => /^(\/private)?\/(tmp|var\/folders)\//.test(path);
/** Files a double-click would run. */
const RUNNABLE = /\.(command|sh|zsh|bash|tool|app|scpt|applescript|workflow|terminal|plist|pkg|dmg|py|rb|pl|js|jar)$/i;

/** Creating a new, everyday document. Replacing one that exists is important. */
export async function isNewDocument(path: string): Promise<boolean> {
  if (!path.startsWith("/") || !isOrdinary(path) || RUNNABLE.test(path)) return false;
  if (isTemporary(path)) return true;
  if (!/^\/Users\/[^/]+\/./.test(path)) return false;
  try {
    const { exists } = await import("@tauri-apps/plugin-fs");
    return (await exists(path)) === false;
  } catch {
    return false;
  }
}

/** Commands that only print something, whatever their (checked) arguments. */
const LOOKING = new Set(
  "ls pwd cat head tail wc file stat du df date whoami uname sw_vers which echo grep find mdfind mdls cd cut tr sort".split(
    " ",
  ),
);
const UNSAFE_OPTION: Record<string, RegExp> = {
  grep: /\s(-[a-z]*r|-d|--(rec|deref|dir))/i,
  find: /\s-(exec|ok|delete|f(ls|print))/i,
  sort: /\s(-[a-z]*[ot]|--)/i,
  file: /\s-[a-z]*C|\s--c/,
};

/**
 * True only for commands that read ordinary files and change nothing.
 * Anything the check can't fully see through (variables, substitutions,
 * escapes, redirects, unknown programs) is not routine.
 */
export function isRoutineCommand(command: string, cwd = ""): boolean {
  if (cwd && !isOrdinary(cwd)) return false;
  if (/^open -a ("[\w ]+"|'[\w ]+'|\w+)$/.test(command.trim())) return true;
  const line = command.replace(/\s2>\s*(\/dev\/null|&1)(?=\s|$)/g, " ");
  if (/[$`\\(){}<>!\0]/.test(line)) return false;
  const bare = line.replace(/["']/g, "");
  // ".." is fine when looking around; the rest of the path rules apply.
  if (SECRETS.test(bare) || HIDDEN.test(bare) || LIBRARY.test(bare)) return false;
  // A wildcard in the middle of a path can stand for a folder checked above.
  if (/[*?[\]][^\s/]*\//.test(bare)) return false;
  return bare
    .split(/&&|\|\||[|;\n\r]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .every((part) => {
      const program = part.split(/\s/)[0];
      return LOOKING.has(program) && !part.includes("&") && !UNSAFE_OPTION[program]?.test(part);
    });
}

/** Whether what a tool read belongs to the owner: their files, not a page, a program's output or a download. */
export function readsOwnFiles(tool: string, input: unknown): boolean {
  if (!input || typeof input !== "object") return false;
  const i = input as Record<string, unknown>;
  if (/\bdownloads\b|\/tmp\/|\/var\/folders\//i.test(JSON.stringify(i))) return false;
  if (tool === "run_shell" || tool === "Bash")
    return isRoutineCommand(String(i.command ?? ""), typeof i.cwd === "string" ? i.cwd : "");
  return ["read_file", "list_files", "search_files", "Read", "Grep", "Glob"].includes(tool);
}

/** Ordered: the most serious thing a command does is what gets said. */
const EFFECTS: [RegExp, string, boolean?][] = [
  [/\bsudo\b|\bdoas\b/, "make a change with full control of your Mac", true],
  [/\b(rm|rmdir|unlink|shred|trash)\b|-delete\b/, "delete something from your Mac", true],
  [/\b(diskutil|dd|mkfs|newfs)\b/, "change a disk on your Mac", true],
  [/\|\s*(ba|z|da)?sh\b|\b(ba|z)?sh\s+-c\b|\beval\b/, "run a program it put together or downloaded", true],
  [/\b(brew|pip3?|npm|pnpm|yarn|gem|cargo|mas)\s+(-\S+\s+)*(i|install|add|upgrade|update)\b/, "install software", true],
  [/\b(shutdown|reboot|halt)\b/, "restart or shut down your Mac", true],
  [/\bgit\s+push\b/, "publish your project's changes online", true],
  [/\b(scp|rsync|sftp|ssh|nc|ftp)\b/, "connect to another computer", true],
  [/\b(curl|wget)\b/, "send or download something over the internet", true],
  [/\b(kill|killall|pkill)\b/, "close a running program", true],
  [/\bchmod\b|\bchown\b|\bdefaults\s+write\b|\blaunchctl\b|\bcrontab\b/, "change a setting on your Mac", true],
  [/\bosascript\b/, "control other apps on your Mac", true],
  [/\bmv\b/, "move or rename something on your Mac"],
  [/\bcp\b/, "copy something on your Mac"],
  [/\bmkdir\b/, "make a new folder"],
  [/\bprint-to-pdf\b|\bcupsfilter\b|\bpandoc\b/, "turn a document into another format, such as a PDF"],
  [/\b(zip|unzip|tar|ditto)\b/, "pack or unpack some files"],
  [/^\s*open\b/, "open a file, app or web page on your Mac"],
  [/(^|[^2])>/, "save something to a file"],
];

/** A command in everyday words, from what it does rather than what the assistant says it does. */
export function describeCommand(command: string, cwd = "", why = ""): PhoneSummary {
  if (isRoutineCommand(command, cwd)) return { wants: "look something up on your Mac", why, importance: "routine" };
  const effect = EFFECTS.find(([pattern]) => pattern.test(command));
  return { wants: effect?.[1] ?? "run a program on your Mac", why, risky: effect ? effect[2] : true };
}

/** “Resume.pdf” in your Documents folder. */
export function describePath(path: string): string {
  if (isTemporary(path)) return "a temporary file";
  const parts = path.split("/").filter(Boolean);
  const name = parts.pop() ?? "";
  if (!parts.length || (parts[0] === "Users" && parts.length === 1)) return `“${name || path}”`;
  return parts[0] === "Users" && parts.length === 2
    ? `“${name}” in your home folder`
    : `“${name}” in your ${parts[parts.length - 1]} folder`;
}

/** Reading or listing: routine unless the path looks private. */
export const looking = (verb: string, path: string): PhoneSummary => ({
  wants: `${verb} ${describePath(path)}${isOrdinary(path) ? "" : " (this may hold private information)"}`,
  importance: path.startsWith("/") && isOrdinary(path) ? "routine" : undefined,
});

/** Writing: routine only for a brand-new everyday document. */
export async function writing(path: string): Promise<PhoneSummary> {
  if (await isNewDocument(path)) return { wants: `save a new file, ${describePath(path)}`, importance: "routine" };
  return { wants: `save changes to ${describePath(path)}`, risky: !isOrdinary(path) || RUNNABLE.test(path) };
}
