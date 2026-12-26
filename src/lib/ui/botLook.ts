/** What an agent looks like, from its name. The body itself is built in components/world/character.ts. */

export interface Look {
  color: string;
  /** Which hat, 0-15, in the order of HATS in character.ts. */
  hat?: number;
}

export function botHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Who wears which hat, in the order of HATS in character.ts. Anyone else gets one from their name. */
const CAST = [
  ["muse"],
  ["scout", "trend", "prospect"],
  ["smith", "sift"],
  ["ink", "reel", "hook", "closer"],
  ["sleuth", "wire", "echo"],
  ["beacon", "compass", "pitch"],
  ["quill", "hawk", "pixel", "mock"],
  ["quant", "lens", "metric", "ledger"],
  ["seeker", "probe"],
  ["tutor", "coach"],
  ["spark", "sketch"],
  ["bolt", "vega"],
  ["atlas", "arch", "drip"],
  ["notes", "folio"],
  ["frame", "bear"],
  ["quiz", "clip", "pulse", "clover"],
];
const KNOWN = new Map(CAST.flatMap((names, hat) => names.map((name) => [name, hat] as const)));

const COATS = [
  "#EFD9BC",
  "#F2A98A",
  "#8FC7E8",
  "#A9D08E",
  "#C8A8E6",
  "#F4C95D",
  "#F29BB0",
  "#7FCFBF",
  "#D9A877",
  "#9DB2F2",
];

/** The same name always looks the same, everywhere. */
export function lookOf(name: string): Look {
  const key = name.trim().toLowerCase();
  const hash = botHash(key);
  return { color: COATS[(hash >>> 8) % COATS.length], hat: KNOWN.get(key) ?? hash % CAST.length };
}
/** You, in the office. */
export const YOU: Look = { color: "#FFFFFF" };
