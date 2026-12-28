/** The office itself in pixels: floors, walls and furniture, all drawn here. */
import { BAND, KITCHEN, TILE, type OfficePlan, type PropName } from "./layout";

type Brush = (color: string, x: number, y: number, w: number, h: number) => void;

const INK = "#2b2733";
const WOOD = { light: "#d9ab72", base: "#c6945c", dark: "#a47243", edge: "#6d4630" };
const METAL = { light: "#dfe4ec", base: "#b4bccb", dark: "#7f889b" };
const LEAF = ["#2f7d4f", "#4aa564", "#76c77a"];

/** A box with an outline, lit from above. */
function box(p: Brush, x: number, y: number, w: number, h: number, color: string, top: string, topH = 1) {
  p(INK, x + 1, y, w - 2, h);
  p(INK, x, y + 1, w, h - 2);
  p(color, x + 1, y + 1, w - 2, h - 2);
  p(top, x + 1, y + 1, w - 2, topH);
}

interface Piece {
  w: number;
  h: number;
  /** Where its top left goes, from the top left of its tile. */
  dx: number;
  dy: number;
  /** Tiles deep: people further forward than this are drawn over it. */
  deep: number;
  paint: (p: Brush) => void;
}

/** The fire in the hearth, from the top left of its picture. */
export const FIRE = { x: 24, y: 43 };

/** The screen on a desk, from the top left of the desk's picture. */
export const SCREEN = { x: 14, y: 3, w: 16, h: 9 };

export const PIECES: Record<PropName, Piece> = {
  desk: {
    w: 44,
    h: 42,
    dx: 2,
    dy: -10,
    deep: 2,
    paint: (p) => {
      p("rgb(20 22 30 / 0.18)", 2, 38, 40, 3);
      for (const x of [2, 37]) box(p, x, 30, 5, 10, WOOD.dark, WOOD.base);
      box(p, 0, 11, 44, 23, WOOD.base, WOOD.light, 17);
      p(WOOD.edge, 1, 29, 42, 1);
      for (const [x, y, w] of [
        [4, 15, 9],
        [32, 14, 8],
        [2, 20, 7],
        [35, 22, 7],
        [9, 26, 12],
        [28, 27, 6],
      ])
        p(WOOD.base, x, y, w, 1);
      box(p, 12, 1, 20, 13, METAL.base, METAL.light);
      p("#262b3a", SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h);
      p("#3b4358", 15, 4, 3, 1);
      p("#3b4358", 15, 5, 1, 1);
      p(INK, 20, 14, 4, 2);
      p(METAL.dark, 17, 16, 10, 1);
      box(p, 13, 19, 14, 6, "#eceff4", "#ffffff");
      for (let i = 0; i < 5; i++) p(METAL.base, 15 + i * 2, 21 + (i % 2), 1, 1);
      p(INK, 30, 20, 4, 5);
      p("#eceff4", 31, 21, 2, 3);
    },
  },
  chair: {
    w: 14,
    h: 14,
    dx: 1,
    dy: 2,
    deep: 0,
    paint: (p) => {
      p("rgb(20 22 30 / 0.2)", 2, 12, 11, 2);
      p(INK, 2, 9, 2, 4);
      p(INK, 10, 9, 2, 4);
      box(p, 1, 0, 12, 11, "#5f7fb8", "#86a5da", 5);
      p("#4a6699", 2, 7, 10, 1);
    },
  },
  table: {
    w: 48,
    h: 36,
    dx: 0,
    dy: -2,
    deep: 2,
    paint: (p) => {
      p("rgb(20 22 30 / 0.18)", 4, 32, 42, 3);
      for (const x of [4, 39]) box(p, x, 26, 5, 9, WOOD.dark, WOOD.base);
      box(p, 0, 2, 48, 28, WOOD.base, WOOD.light, 22);
      p(WOOD.edge, 1, 25, 46, 1);
      for (const [x, y, w] of [
        [4, 6, 12],
        [30, 8, 13],
        [6, 20, 10],
        [27, 21, 14],
      ])
        p(WOOD.base, x, y, w, 1);
      p("#fdfcf7", 8, 10, 9, 7);
      for (const y of [12, 14]) p("#b9bfcc", 10, y, 5, 1);
      p("#fdfcf7", 33, 11, 8, 7);
      p("#f29b7f", 34, 13, 6, 2);
      p("#f2ede2", 22, 12, 5, 5);
      p("#7a4f38", 23, 13, 3, 2);
    },
  },
  plant: {
    w: 18,
    h: 30,
    dx: -1,
    dy: -15,
    deep: 1,
    paint: (p) => {
      p("rgb(20 22 30 / 0.2)", 3, 27, 13, 3);
      const leaves: [number, number, number, number, number][] = [
        [8, 0, 3, 17, 1],
        [4, 4, 3, 13, 0],
        [12, 3, 3, 14, 0],
        [1, 8, 3, 8, 1],
        [15, 8, 2, 7, 1],
        [6, 6, 2, 11, 2],
        [11, 8, 2, 9, 2],
      ];
      for (const [x, y, w, h] of leaves) p("#1d4a37", x - 1, y + 1, w + 2, h);
      for (const [x, y, w, h, c] of leaves) p(LEAF[c], x, y, w, h);
      box(p, 4, 17, 11, 12, "#e8e2d8", "#ffffff", 2);
      p("#c9c0b2", 12, 19, 2, 9);
    },
  },
  cooler: {
    w: 14,
    h: 34,
    dx: 1,
    dy: -19,
    deep: 1,
    paint: (p) => {
      p("rgb(20 22 30 / 0.2)", 1, 32, 13, 2);
      box(p, 2, 0, 10, 13, "#a9dcf5", "#dff4ff", 2);
      p("#7cc0e8", 3, 7, 8, 5);
      p("#ffffff", 4, 3, 1, 6);
      box(p, 0, 12, 14, 21, METAL.light, "#ffffff", 2);
      p(INK, 3, 17, 8, 6);
      p("#5aa9e6", 4, 18, 2, 2);
      p("#e6665a", 8, 18, 2, 2);
      p(METAL.base, 1, 29, 12, 3);
    },
  },
  counter: {
    w: 64,
    h: 38,
    dx: 0,
    dy: -23,
    deep: 1,
    paint: (p) => {
      p("rgb(20 22 30 / 0.2)", 1, 36, 63, 2);
      box(p, 0, 12, 64, 25, WOOD.base, "#f4f1ea", 11);
      p(INK, 1, 23, 62, 1);
      for (const x of [2, 22, 42]) {
        p(WOOD.light, x, 25, 19, 10);
        p(WOOD.dark, x, 34, 19, 1);
        p(INK, x + 7, 27, 5, 1);
      }
      // The coffee machine, its jug and some mugs.
      box(p, 5, 0, 17, 20, "#4a5061", "#6a7185", 4);
      p("#e6665a", 8, 2, 2, 2);
      p("#76c77a", 12, 2, 2, 2);
      p("#20232d", 8, 8, 11, 10);
      p("#7a4f38", 10, 11, 7, 6);
      p("#dfe4ec", 10, 10, 7, 1);
      for (const x of [26, 33]) {
        p("#f2ede2", x, 14, 5, 5);
        p("#f29b7f", x, 16, 5, 1);
        p("#cfc8ba", x + 5, 15, 1, 3);
      }
      box(p, 44, 14, 16, 8, METAL.base, METAL.dark);
      p(METAL.light, 46, 17, 12, 3);
      p(INK, 51, 8, 2, 7);
      p(INK, 51, 8, 5, 2);
    },
  },
  fridge: {
    w: 18,
    h: 44,
    dx: 1,
    dy: -29,
    deep: 1,
    paint: (p) => {
      p("rgb(20 22 30 / 0.2)", 1, 42, 17, 2);
      box(p, 0, 0, 18, 43, METAL.light, "#f7f9fc", 3);
      p(METAL.dark, 1, 16, 16, 1);
      p(METAL.base, 14, 3, 3, 38);
      p(INK, 3, 9, 1, 5);
      p(INK, 3, 19, 1, 8);
      p("#ffd93d", 8, 7, 3, 3);
      p("#f29bb0", 7, 22, 4, 4);
    },
  },
  shelf: {
    w: 32,
    h: 44,
    dx: 0,
    dy: -29,
    deep: 1,
    paint: (p) => {
      p("rgb(20 22 30 / 0.2)", 1, 42, 31, 2);
      box(p, 0, 0, 32, 43, WOOD.dark, WOOD.light, 2);
      const spines = ["#e6665a", "#5aa9e6", "#f4c95d", "#76c77a", "#c8a8e6", "#f29b7f", "#eceff4"];
      for (const [row, y] of [4, 17, 30].entries()) {
        p("#5b3a28", 2, y, 28, 11);
        for (let i = 0; i < 8; i++) {
          if ((i + row * 3) % 7 === 6) continue;
          const tall = 7 + ((i * 5 + row) % 3);
          p(spines[(i * 3 + row) % spines.length], 3 + i * 3 + (i > 4 ? 2 : 0), y + 11 - tall, 2, tall);
        }
      }
    },
  },
  hearth: {
    w: 48,
    h: 50,
    dx: 0,
    dy: -35,
    deep: 1,
    paint: (p) => {
      p("rgb(20 22 30 / 0.2)", 1, 48, 47, 2);
      box(p, 12, 0, 24, 14, "#7b7486", "#9b94a6", 2);
      box(p, 4, 12, 40, 37, "#7b7486", "#9b94a6", 2);
      // Stones, laid in courses.
      for (let row = 0; row < 6; row++) {
        for (let i = 0; i < 5; i++) p("#645d70", 5 + ((i * 9 + (row % 2) * 4) % 37), 16 + row * 5, 1, 4);
        p("#645d70", 5, 20 + row * 5, 38, 1);
      }
      box(p, 0, 12, 48, 5, WOOD.base, WOOD.light, 2);
      box(p, 12, 23, 24, 26, "#241a22", "#3b2830", 1);
      p("#5b3a28", 15, 43, 18, 3);
      p("#7a4f38", 17, 42, 13, 2);
      // An anvil on the mantel: this is a forge, after all.
      p(INK, 18, 5, 13, 3);
      p(INK, 15, 6, 4, 1);
      p(INK, 22, 8, 5, 2);
      p(INK, 20, 10, 9, 2);
      p("#b4bccb", 19, 5, 11, 1);
    },
  },
  sofa: {
    w: 48,
    h: 26,
    dx: 0,
    dy: -10,
    deep: 0,
    paint: (p) => {
      p("rgb(20 22 30 / 0.2)", 2, 24, 45, 2);
      box(p, 0, 0, 48, 24, "#4f9d8d", "#74c0af", 3);
      for (const x of [6, 24]) box(p, x, 9, 18, 10, "#68b5a5", "#8dd2c3", 4);
      box(p, 0, 6, 7, 18, "#5aab9b", "#8dd2c3", 2);
      box(p, 41, 6, 7, 18, "#5aab9b", "#8dd2c3", 2);
    },
  },
};

const painted = new Map<string, HTMLCanvasElement>();

function paint(w: number, h: number, draw: (p: Brush) => void): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  draw((color, x, y, width, height) => {
    g.fillStyle = color;
    g.fillRect(x, y, width, height);
  });
  return canvas;
}

export function picture(name: PropName): HTMLCanvasElement {
  let canvas = painted.get(name);
  if (!canvas) painted.set(name, (canvas = paint(PIECES[name].w, PIECES[name].h, PIECES[name].paint)));
  return canvas;
}

const FACE = { cap: "#fffdf8", base: "#eee7dc", foot: "#cdc3b6" };
const mix = (color: string, amount: number, other: string) => `color-mix(in srgb, ${color} ${amount}%, ${other})`;

/** Each team has a floor of its own: boards, checks, carpet or bricks, in a hint of the team's colour. */
function ground(p: Brush, style: number, tint: string, x: number, y: number) {
  const [px, py] = [x * TILE, y * TILE];
  switch (style % 4) {
    case 0: {
      const [board, seam] = [mix(tint, 14, "#d2a878"), mix(tint, 14, "#b98b5c")];
      p(board, px, py, TILE, TILE);
      if ((x + y) % 3 === 0) p(mix(tint, 14, "#dab487"), px, py, TILE, 7);
      p(seam, px, py + 7, TILE, 1);
      p(seam, px, py + 15, TILE, 1);
      if (x % 3 === 0) p(seam, px + 4, py, 1, 7);
      if (x % 3 === 1) p(seam, px + 11, py + 8, 1, 7);
      break;
    }
    case 1:
      p((x + y) % 2 ? mix(tint, 22, "#e6e0d8") : mix(tint, 34, "#d3cbc4"), px, py, TILE, TILE);
      break;
    case 2:
      p(mix(tint, 38, "#8a8fa3"), px, py, TILE, TILE);
      for (const at of [3, 11]) p(mix(tint, 55, "#a4a9bb"), px + at, py + at, 2, 2);
      break;
    default: {
      const seam = mix(tint, 18, "#a69a92");
      p(mix(tint, 22, "#cbbfb4"), px, py, TILE, TILE);
      p(seam, px, py + 7, TILE, 1);
      p(seam, px, py + 15, TILE, 1);
      p(seam, px + 7, py, 1, 7);
      p(seam, px + 15, py + 8, 1, 7);
    }
  }
}

/** Everything that never moves, painted once: floors, walls, windows and rugs. */
export function paintShell(plan: OfficePlan, colors: Map<string, string>): HTMLCanvasElement {
  const { w, h, floor } = plan;
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && floor[y * w + x] === 1;
  return paint(w * TILE, h * TILE, (p) => {
    p(INK, 0, 0, w * TILE, h * TILE);
    p(FACE.cap, 2, 2, w * TILE - 4, h * TILE - 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!at(x, y)) continue;
        const room =
          plan.rooms.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y < r.y + r.d) ??
          plan.rooms.find((r) => x >= r.x && x < r.x + r.w && y < r.y)!;
        const tint = colors.get(room.id) ?? "#8fb8c9";
        const px = x * TILE;
        const py = y * TILE;
        if (room.id === KITCHEN) {
          p((x + y) % 2 ? "#e4d9c8" : "#d3c4ae", px, py, TILE, TILE);
          continue;
        }
        ground(p, plan.rooms.indexOf(room), tint, x, y);
      }
    // Edges: a dark line wherever wall meets floor, and soft shade under each wall.
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!at(x, y)) continue;
        const px = x * TILE;
        const py = y * TILE;
        if (!at(x - 1, y)) {
          p(INK, px - 2, py, 2, TILE);
          p("rgb(20 22 30 / 0.12)", px, py, 3, TILE);
        }
        if (!at(x + 1, y)) p(INK, px + TILE, py, 2, TILE);
        if (!at(x, y + 1)) p(INK, px - 2, py + TILE, TILE + 4, 2);
        if (!at(x, y - 1)) p("rgb(20 22 30 / 0.14)", px, py, TILE, 4);
      }
    const hour = new Date().getHours();
    const [sky, glow, beam] =
      hour >= 7 && hour < 17
        ? ["#8ecbf2", "#c9e9ff", "rgb(255 250 225 / 0.2)"]
        : hour >= 5 && hour < 20
          ? ["#f0a077", "#ffd2a8", "rgb(255 180 110 / 0.2)"]
          : ["#2c3463", "#5461a0", "rgb(120 140 230 / 0.1)"];
    for (const room of plan.rooms) {
      const tint = colors.get(room.id) ?? "#d9ab72";
      const top = (room.y - BAND) * TILE;
      for (let x = room.x; x < room.x + room.w; x++) {
        if (at(x, room.y - 1)) continue;
        const px = x * TILE;
        const [from, to] = [at(x - 1, room.y - 1) ? 2 : 0, at(x + 1, room.y - 1) ? 2 : 0];
        p(INK, px, top + 14, TILE, 2);
        p(mix(tint, 16, FACE.base), px, top + 16, TILE, 32);
        p(mix(tint, 70, "#ffffff"), px, top + 16, TILE, 2);
        p(FACE.foot, px, top + 43, TILE, 3);
        p(INK, px, top + 46, TILE, 2);
        if (from) p(INK, px - 2, top, 2, 48);
        if (to) p(INK, px + TILE, top, 2, 48);
      }
      if (room.id === KITCHEN) continue;
      // Windows, over the middle of the room and clear of its sign and any doorway.
      const count = Math.max(1, Math.floor((room.w - 4) / 6));
      for (let i = 0; i < count; i++) {
        const x = Math.round((room.x + 2 + ((room.w - 2) * (i + 0.5)) / count) * TILE) - 17;
        const tall = plan.props.some(
          (q) => q.y === room.y && q.name !== "desk" && q.x * TILE < x + 38 && (q.x + 2) * TILE > x - 4,
        );
        if (tall) continue;
        const y = top + 19;
        p(INK, x, y, 34, 20);
        p("#ffffff", x + 1, y + 1, 32, 18);
        p(sky, x + 3, y + 3, 13, 14);
        p(sky, x + 18, y + 3, 13, 14);
        for (let k = 0; k < 5; k++) for (const pane of [6, 21]) p(glow, x + pane + 5 - k, y + 5 + k * 2, 3, 2);
        p(INK, x - 1, y + 20, 36, 2);
        // What comes in through it, lying across the floor.
        for (let k = 0; k < 44; k++)
          for (const pane of [0, 17]) p(beam, x + 2 + pane + Math.floor(k / 3), room.y * TILE + k, 14, 1);
      }
    }
    for (const prop of plan.props) {
      if (prop.name !== "table" && prop.name !== "sofa") continue;
      const room = plan.rooms.find((r) => prop.x >= r.x && prop.x < r.x + r.w && prop.y >= r.y && prop.y < r.y + r.d)!;
      const tint = room.id === KITCHEN ? "#e59a6a" : (colors.get(room.id) ?? "#8fb8c9");
      const [x, y] = [prop.x * TILE - 18, prop.y * TILE - 14];
      p(mix(tint, 55, "#4a4358"), x, y, 84, 60);
      p(mix(tint, 55, "#ffffff"), x + 2, y + 2, 80, 56);
      p(mix(tint, 80, "#ffffff"), x + 5, y + 5, 74, 50);
      p(mix(tint, 45, "#ffffff"), x + 7, y + 7, 70, 46);
    }
  });
}
