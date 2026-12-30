/** What an agent looks like, from its name. The body is built in components/world/figure.ts. */

export const SPECIES = [
  "cat",
  "fox",
  "bear",
  "rabbit",
  "frog",
  "panda",
  "koala",
  "raccoon",
  "owl",
  "dog",
  "penguin",
  "mouse",
  "elephant",
] as const;
export const OUTFITS = ["hoodie", "shirt", "dungarees", "jumper", "tee", "jacket"] as const;
export const EXTRAS = ["none", "none", "glasses", "headphones", "beanie", "cap", "bow", "scarf"] as const;

export type Species = (typeof SPECIES)[number];

export interface Look {
  species: Species;
  /** Which of its species' coats, counted round. */
  coat: number;
  outfit: (typeof OUTFITS)[number];
  extra: (typeof EXTRAS)[number];
  color: string;
  accent: string;
}

const COLORS = ["#e8694f", "#4f8df5", "#3fa27c", "#f0b03f", "#8b6fd8", "#e07aa6", "#3d4a6b", "#4fb3bf", "#b8653f"];
const ACCENTS = ["#fff4dc", "#ffd166", "#2f3550", "#9be0c8", "#ffb4a2"];

export function botHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The elephant came last. Counting round the first twelve keeps everybody else the animal they already were. */
const FIRST = 12;

/** Who is what, in the order of SPECIES and round again, so a team is a mix. Anyone else is decided by their name. */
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

const looks = new Map<string, Look>();

/** The same name always looks the same, everywhere, and is always the same object. */
export function lookOf(name: string): Look {
  const key = name.trim().toLowerCase();
  let look = looks.get(key);
  if (!look) {
    const hash = botHash(key);
    const pick = <T>(from: readonly T[], turn: number) => from[(hash >>> turn) % from.length];
    const hat = KNOWN.get(key) ?? ((hash >>> 24) % SPECIES.length === FIRST ? FIRST : hash % FIRST);
    look = {
      species: SPECIES[hat <= FIRST ? hat : hat % FIRST],
      coat: hash >>> 5,
      outfit: pick(OUTFITS, 8),
      extra: pick(EXTRAS, 12),
      color: pick(COLORS, 16),
      accent: pick(ACCENTS, 20),
    };
    looks.set(key, look);
  }
  return look;
}

/** You, in the office. */
export const YOU: Look = {
  species: "cat",
  coat: 2,
  outfit: "hoodie",
  extra: "headphones",
  color: "#4f8df5",
  accent: "#fff4dc",
};
