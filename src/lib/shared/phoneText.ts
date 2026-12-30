/** Turning a model's Markdown into a message anyone can read in a chat app. */

/** What stands in for code: the owner's phone is no place to read it. */
const LEFT_OUT = "(I left the technical part out. You can see it in Pebble Agents on your Mac.)";

/** The owner asked to see code itself ("show me the code"), not for something made with it. */
export const wantsCode = (message: string) =>
  /\b(show|paste|give|send)\s+(me\s+)?(the\s+|that\s+|your\s+|its\s+)?(exact\s+|source\s+)?(code|script|snippet|command)\b/i.test(
    message,
  );

/**
 * Plain words only: code blocks, web page source and command lines become one
 * short note, and Markdown marks (shown literally by Telegram) are removed.
 */
export function forPhone(text: string): string {
  const plain = text
    .replace(/```[\s\S]*?(```|$)/g, `\n${LEFT_OUT}\n`)
    .replace(/<!doctype html[\s\S]*?(<\/html>|$)|<(html|style|script|svg)\b[\s\S]*?(<\/\2>|$)/gi, `\n${LEFT_OUT}\n`)
    .replace(/<\/?[a-z][a-z0-9-]*(\s[^<>]*)?\/?>/gi, "")
    .replace(/^\s*\$ .+$/gm, LEFT_OUT)
    .replace(/^\s*\|?[\s:|-]*-{3,}[\s:|-]*$/gm, "")
    .replace(/^\s*\|(.+)\|\s*$/gm, (_, row: string) =>
      row
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean)
        .join(" · "),
    )
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^(\s*)[*-]\s+/gm, "$1• ")
    .replace(/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g, (_, label: string, url: string) =>
      label === url ? url : `${label}: ${url}`,
    )
    .replace(/(\*\*|__)(?=\S)([^\n]*?\S)\1/g, "$2")
    .replace(/`([^`\n]+)`/g, "$1");
  // One note is enough, however many blocks were removed.
  const [first, ...rest] = plain.split(LEFT_OUT);
  return (rest.length ? first + LEFT_OUT + rest.join("") : first)
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The first `max` characters, cut at a word. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/\s+\S*$/, "")}…`;
}
