/** Paints one of Forge's animal colleagues, pixel by pixel, from a Look. */
import type { Look, Species } from "@/lib/ui/botLook";

export const FIGURE_W = 20;
export const FIGURE_H = 32;
export const OUTLINE = "#29242f";
const CHEEK = "#f59a94";
const INNER = "#f4b3b0";

export interface Expression {
  view: "front" | "back" | "side";
  /** Which foot is up: 0 is neither. */
  step: number;
  eyes?: "open" | "shut";
  mouth?: "smile" | "open" | "frown";
}

interface Coat {
  fur: string;
  /** Muzzle, belly and tail tip. */
  pale: string;
  /** Markings: ear tips, masks and patches. */
  mark: string;
}

const COATS: Record<Species, Coat[]> = {
  cat: [
    { fur: "#eda04f", pale: "#ffe6c4", mark: "#c97a33" },
    { fur: "#8d95a8", pale: "#e6e9f0", mark: "#6a7186" },
    { fur: "#f3e4cd", pale: "#fffaf0", mark: "#c9a27a" },
  ],
  fox: [
    { fur: "#e9763a", pale: "#fff1df", mark: "#5a342b" },
    { fur: "#dfe7f0", pale: "#ffffff", mark: "#8fa0b8" },
  ],
  bear: [
    { fur: "#9a6641", pale: "#e2bb8f", mark: "#754a2d" },
    { fur: "#d9a05b", pale: "#f8dfb4", mark: "#b47d3c" },
  ],
  rabbit: [
    { fur: "#f1ebe6", pale: "#ffffff", mark: "#d6c9c0" },
    { fur: "#c7a07c", pale: "#f3e2cd", mark: "#a57d59" },
  ],
  frog: [
    { fur: "#6dbb63", pale: "#d5efb0", mark: "#4c9748" },
    { fur: "#4fb09a", pale: "#cdf0d8", mark: "#378674" },
  ],
  panda: [{ fur: "#f6f3ee", pale: "#ffffff", mark: "#3b3744" }],
  koala: [{ fur: "#a5abb9", pale: "#dfe2ea", mark: "#7f8698" }],
  raccoon: [{ fur: "#9c9aa3", pale: "#efecea", mark: "#46424f" }],
  owl: [
    { fur: "#a87850", pale: "#f2d9b0", mark: "#7d5535" },
    { fur: "#7d7fa6", pale: "#dcdcf0", mark: "#5b5d84" },
  ],
  dog: [
    { fur: "#e0b37c", pale: "#fbeed8", mark: "#99643c" },
    { fur: "#f3eee6", pale: "#ffffff", mark: "#6b5a55" },
  ],
  penguin: [{ fur: "#3f4a68", pale: "#fbf8f1", mark: "#2f3850" }],
  mouse: [
    { fur: "#b3a9b4", pale: "#ece4ea", mark: "#93889a" },
    { fur: "#d7b9a4", pale: "#f7e8dc", mark: "#b7947d" },
  ],
};

export const coatOf = ({ species, coat }: Look): Coat => COATS[species][coat % COATS[species].length];

/** Lighter above zero, darker below. */
function shade(hex: string, by: number): string {
  const n = parseInt(hex.slice(1), 16);
  const part = (shift: number) => {
    const v = (n >> shift) & 255;
    return Math.round(by > 0 ? v + (255 - v) * by : v * (1 + by));
  };
  return `#${((1 << 24) | (part(16) << 16) | (part(8) << 8) | part(0)).toString(16).slice(1)}`;
}

/** The figure as a colour for each pixel, row by row. Empty is see-through. */
export function paintFigure(look: Look, { view, step, eyes = "open", mouth = "smile" }: Expression): string[] {
  const dots = new Array<string>(FIGURE_W * FIGURE_H).fill("");
  const box = (color: string, x: number, y: number, w = 1, h = 1) => {
    for (let j = Math.max(0, y); j < Math.min(FIGURE_H, y + h); j++)
      for (let i = Math.max(0, x); i < Math.min(FIGURE_W, x + w); i++) dots[j * FIGURE_W + i] = color;
  };
  /** The same on both sides. */
  const both = (color: string, x: number, y: number, w = 1, h = 1) => {
    box(color, x, y, w, h);
    box(color, FIGURE_W - x - w, y, w, h);
  };
  const { species, outfit, extra, color, accent } = look;
  const { fur, pale, mark } = coatOf(look);
  const furry = shade(fur, -0.14);
  const side = view === "side";
  const back = view === "back";
  const front = view === "front";

  // Tail: behind them, so it shows from the back and the side.
  if (!front && !["frog", "koala", "penguin", "owl"].includes(species)) {
    const x = side ? 2 : 12;
    if (species === "bear" || species === "rabbit" || species === "panda") box(pale, side ? 4 : 9, 24, 3, 3);
    else {
      const wide = species === "fox" || species === "raccoon" ? 4 : 2;
      box(fur, x, 20, wide, 7);
      box(species === "raccoon" ? mark : pale, x, 19, wide, 2);
      if (species === "raccoon") box(mark, x, 23, wide, 2);
    }
  }

  // Legs, trousers and feet.
  const trousers = outfit === "dungarees" ? shade(color, -0.12) : "#474b63";
  const paw = species === "penguin" || species === "owl" ? "#f0a03c" : furry;
  const legs: [number, number][] = side
    ? [
        [step === 1 ? 5 : 7, step === 2 ? 1 : 0],
        [step === 1 ? 11 : 10, step === 1 ? 1 : 0],
      ]
    : [
        [6, step === 1 ? 1 : 0],
        [11, step === 2 ? 1 : 0],
      ];
  for (const [x, up] of legs) {
    box(trousers, x, 26, 3, 3 - up);
    box(paw, x, 29 - up, side ? 4 : 3, 2);
  }

  // Body and arms.
  const dark = shade(color, -0.2);
  const [bx, bw] = side ? [6, 8] : [5, 10];
  box(color, bx, 19, bw, 8);
  box(dark, bx + bw - 1, 20, 1, 7);
  box(dark, bx, 26, bw);
  if (side) {
    box(dark, 9, 21, 3, 4);
    box(fur, 9 + (step === 1 ? 1 : 0), 25, 3, 2);
  } else {
    both(dark, 3, 20, 2, 5);
    both(fur, 3, 24, 2, 2);
  }
  if (outfit === "jumper") for (const y of [21, 24]) box(accent, bx, y, bw);
  if (outfit === "dungarees") {
    box(accent, bx, 19, bw, 3);
    if (!side) both(color, 6, 19, 2, 3);
  }
  if (front) {
    if (outfit === "hoodie") {
      both(accent, 8, 20, 1, 3);
      box(dark, 7, 24, 6, 1);
    }
    if (outfit === "shirt") {
      both("#ffffff", 7, 19, 2, 2);
      box(accent, 9, 20, 2, 6);
    }
    if (outfit === "tee") box(accent, 8, 22, 4, 2);
    if (outfit === "jacket") {
      box(accent, 8, 19, 4, 7);
      both(dark, 7, 19, 1, 7);
    }
    if (outfit === "dungarees") both("#ffd166", 7, 22);
  }
  if (back && outfit === "hoodie") box(dark, 6, 19, 8, 3);

  // Ears go behind the head.
  const ear = (x: number, y: number, w: number, h: number, c: string, inside?: string) => {
    box(c, x, y, w, h);
    if (inside && !back) box(inside, x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 1));
    if (side) return;
    box(c, FIGURE_W - x - w, y, w, h);
    if (inside && !back) box(inside, FIGURE_W - x - w + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 1));
  };
  const at = side ? 5 : 3;
  switch (species) {
    case "cat":
    case "fox": {
      const tip = species === "fox" ? mark : fur;
      ear(at + 1, 4, 2, 2, tip);
      ear(at, 6, 5, 4, fur, INNER);
      break;
    }
    case "rabbit":
      ear(at + 2, 0, 3, 9, fur, INNER);
      break;
    case "bear":
    case "panda":
      ear(at, 6, 4, 4, species === "panda" ? mark : fur, species === "panda" ? undefined : pale);
      break;
    case "raccoon":
      ear(at, 6, 4, 4, mark, pale);
      break;
    case "mouse":
      ear(at - 1, 3, 6, 6, fur, INNER);
      break;
    case "koala":
      ear(side ? 4 : 1, 7, 5, 6, fur, pale);
      break;
    case "owl":
      ear(at, 5, 2, 5, mark);
      break;
    case "frog":
      ear(at + 1, 5, 5, 5, fur);
      break;
  }

  // Head.
  box(fur, 4, 8, 12, 12);
  box(fur, 3, 10, 14, 8);
  box(shade(fur, 0.25), 5, 8, 7);
  box(furry, 5, 19, 10);
  box(furry, 16, 11, 1, 6);
  if (species === "dog") {
    if (side) box(mark, 4, 9, 4, 8);
    else both(mark, 2, 9, 3, 8);
  }
  if (species === "cat") {
    box(mark, 9, 8, 2, 3);
    both(mark, 6, 8, 1, 2);
  }
  if (back && species === "raccoon") box(mark, 8, 8, 4, 5);

  if (!back) {
    const eye = side ? [12] : [6, 12];
    if (species === "penguin" || species === "owl") {
      if (side) box(pale, 10, 11, 7, 8);
      else both(pale, 4, 11, 6, 7);
    }
    if (species === "raccoon") box(mark, side ? 9 : 3, 12, side ? 8 : 14, 4);
    if (species === "panda") for (const x of eye) box(mark, x - 1, 12, 4, 4);
    if (species === "fox") {
      if (side) box(pale, 11, 16, 6, 3);
      else both(pale, 3, 15, 4, 3);
    }
    // Muzzle, or a beak.
    const mx = side ? 14 : 7;
    if (species === "penguin" || species === "owl") {
      box("#f0a03c", side ? 16 : 8, 15, side ? 3 : 4, 2);
      box("#c9772a", side ? 16 : 9, 17, 2);
    } else if (species !== "frog") {
      box(pale, mx, 15, side ? 5 : 6, 4);
      const big = species === "koala";
      box(
        big ? "#454150" : species === "rabbit" || species === "mouse" ? CHEEK : OUTLINE,
        side ? 17 : 9,
        big ? 14 : 15,
        2,
        big ? 3 : 1,
      );
    }
    // Eyes. A frog's are on top of its head.
    const ey = species === "frog" ? 7 : 13;
    for (const [i, base] of eye.entries()) {
      const x = species === "frog" ? (side ? 7 : i ? 13 : 5) : base;
      const masked = species === "panda" || species === "raccoon";
      if (species === "frog") box("#ffffff", x - (i || side ? 1 : 0), ey - 1, 3, 3);
      if (eyes === "shut") box(masked ? pale : OUTLINE, x, ey + 1, 2);
      else {
        box(masked ? "#ffffff" : OUTLINE, x, ey, 2, 2);
        box(masked ? OUTLINE : "#ffffff", masked ? x + 1 : x, masked ? ey + 1 : ey);
      }
    }
    if (!side && species !== "panda" && species !== "raccoon") both(CHEEK, 4, 16, 2);
    if (species === "penguin" || species === "owl") {
      if (mouth === "open") box("#8c3a3a", side ? 16 : 9, 17, 2, 2);
    } else {
      const y = 17;
      const cx = side ? 16 : 9;
      if (mouth === "open") box("#8c3a3a", cx, y - 1, 2, 2);
      else if (species === "frog") box(mark, side ? 11 : 6, mouth === "frown" ? y - 1 : y, side ? 6 : 8);
      else {
        box(shade(pale, -0.45), cx, mouth === "frown" ? y - 1 : y, 2);
        if (!side) both(shade(pale, -0.45), 8, mouth === "frown" ? y : y - 1);
      }
    }
  }

  // Something of their own.
  const hat = species === "frog" ? 9 : 7;
  if (extra === "beanie") {
    box(accent, 5, hat - 1, 10, 3);
    box(shade(accent, -0.2), 4, hat + 2, 12, 2);
    box(color, 9, hat - 3, 2, 2);
  } else if (extra === "cap") {
    box(color, 5, hat, 10, 3);
    box(dark, back ? 6 : side ? 13 : 4, hat + 3, back ? 8 : side ? 6 : 12, 1);
  } else if (extra === "headphones") {
    box("#3a3f55", 4, 7, 12, 1);
    if (side) box(accent, 8, 11, 3, 5);
    else both(accent, 1, 11, 3, 5);
  } else if (extra === "bow") {
    box(accent, side ? 5 : 12, 7, 5, 3);
    box(shade(accent, -0.25), side ? 7 : 14, 8);
  } else if (extra === "scarf") {
    box(accent, side ? 6 : 4, 19, side ? 9 : 12, 2);
    if (!back) box(shade(accent, -0.15), side ? 11 : 12, 21, 2, 4);
  } else if (extra === "glasses" && !back) {
    const lens = (x: number) => {
      const y = species === "frog" ? 6 : 12;
      box("#ffd166", x, y, 4);
      box("#ffd166", x, y + 3, 4);
      box("#ffd166", x - 1, y + 1, 1, 2);
      box("#ffd166", x + 3, y + 1, 1, 2);
    };
    if (side) lens(species === "frog" ? 7 : 11);
    else {
      lens(species === "frog" ? 4 : 5);
      lens(species === "frog" ? 13 : 12);
      box("#ffd166", 9, species === "frog" ? 7 : 13, 2);
    }
  }

  // One dark line round it all, so everybody stands out on any floor.
  const solid = dots.map(Boolean);
  for (let y = 0; y < FIGURE_H; y++)
    for (let x = 0; x < FIGURE_W; x++) {
      const i = y * FIGURE_W + x;
      const near =
        (x > 0 && solid[i - 1]) || (x < FIGURE_W - 1 && solid[i + 1]) || solid[i - FIGURE_W] || solid[i + FIGURE_W];
      if (!solid[i] && near) dots[i] = OUTLINE;
    }
  return dots;
}
