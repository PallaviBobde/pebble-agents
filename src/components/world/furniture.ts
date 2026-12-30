/** The office itself: floors, walls and furniture, drawn like the people in it, round and inked, sharp at any size. */
import { BAND, KITCHEN, TILE, type OfficePlan, type PropName } from "./layout";

export const INK = "#2a2040";
/** How thick the line round everything is, in map pixels. */
const LINE = 0.55;
const SHADOW = "rgb(42 32 64 / 0.16)";
const WOOD = { top: "#f3bd7c", grain: "#e2a560", front: "#cf8a4d", dark: "#a8683a" };
const STONE = { base: "#a79fc0", light: "#c0b9d6", dark: "#8a81a8" };
const WHITE = "#fffaf2";
const RED = "#ff6b6b";
const YELLOW = "#ffd042";
const GREEN = "#62c274";

/** Draws in map pixels. Everything with a line round it is inked; `flat` things are paint. */
export class Pen {
  constructor(private readonly g: CanvasRenderingContext2D) {
    g.lineJoin = g.lineCap = "round";
  }

  /** A rounded box, with its front in another colour when it has one. */
  box(color: string, x: number, y: number, w: number, h: number, r: number, front?: string, tall = 0) {
    const shape = new Path2D();
    shape.roundRect(x + LINE / 2, y + LINE / 2, w - LINE, h - LINE, r);
    this.fill(color, shape);
    if (front) {
      this.g.save();
      this.g.clip(shape);
      this.flat(front, x, y + h - tall, w, tall);
      this.g.restore();
    }
    this.ink(shape);
  }

  oval(color: string, x: number, y: number, rx: number, ry = rx, inked = true) {
    const shape = new Path2D();
    shape.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    this.fill(color, shape);
    if (inked) this.ink(shape);
  }

  /** Any shape, as an SVG path. */
  path(color: string, d: string, inked = true) {
    const shape = new Path2D(d);
    this.fill(color, shape);
    if (inked) this.ink(shape);
  }

  flat(color: string, x: number, y: number, w: number, h: number, r = 0) {
    const shape = new Path2D();
    shape.roundRect(x, y, w, h, r);
    this.fill(color, shape);
  }

  line(color: string, d: string, wide = LINE) {
    this.g.strokeStyle = color;
    this.g.lineWidth = wide;
    this.g.stroke(new Path2D(d));
  }

  private fill(color: string, shape: Path2D) {
    this.g.fillStyle = color;
    this.g.fill(shape);
  }

  private ink(shape: Path2D) {
    this.g.strokeStyle = INK;
    this.g.lineWidth = LINE;
    this.g.stroke(shape);
  }
}

interface Piece {
  w: number;
  h: number;
  /** Where its top left goes, from the top left of its tile. */
  dx: number;
  dy: number;
  /** Tiles deep: people further forward than this are drawn over it. */
  deep: number;
  paint: (p: Pen) => void;
}

/** The fire in the hearth, from the top left of its picture. */
export const FIRE = { x: 24, y: 44 };

/** The screen on a desk, from the top left of the desk's picture. */
export const SCREEN = { x: 14, y: 2.5, w: 16, h: 9.5 };

/** Somewhere to put things: a wooden top, its front edge and two legs. */
function woodenTop(p: Pen, w: number, y: number, h: number, floor: number) {
  p.oval(SHADOW, w / 2, floor, w / 2 - 1, 2.4, false);
  for (const x of [3, w - 8]) p.box(WOOD.dark, x, y + h - 5, 5, floor - y - h + 5.5, 1.8);
  p.box(WOOD.top, 0, y, w, h, 4.5, WOOD.front, 5.5);
  p.line("#ffd9a3", `M4 ${y + 1.8}H${w - 4}`, 0.9);
}

export const PIECES: Record<PropName, Piece> = {
  desk: {
    w: 44,
    h: 42,
    dx: 2,
    dy: -10,
    deep: 2,
    paint: (p) => {
      woodenTop(p, 44, 11, 23, 39);
      p.line(WOOD.grain, "M4 25.5H11M34 26H40M36 15.5H40", 0.8);
      p.box("#8d88a8", 19.5, 12, 5, 5, 1);
      p.oval("#a7a2c0", 22, 17, 6, 1.5);
      p.box("#f1effa", 11.5, 0, 21, 14.5, 3.2);
      p.flat("#3a3557", SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h, 1.6);
      p.line("#6d678f", "M16.5 6.5L18.5 4.5M16.5 9L21 4.5", 0.9);
      p.box(WHITE, 13.5, 20, 14, 5.6, 1.9);
      p.line("#b9b3d0", "M15.8 22H25.2M16.8 23.8H24.2", 0.7);
      p.oval(WHITE, 31.4, 22.8, 1.7, 2.3);
      p.path("#ffe27a", "M4.2 17.2L9 16.6L9.6 21.4L4.8 22Z");
    },
  },
  chair: {
    w: 14,
    h: 14,
    dx: 1,
    dy: 2,
    deep: 0,
    paint: (p) => {
      p.oval(SHADOW, 7, 12.6, 5.6, 1.2, false);
      p.line(INK, "M4 9.5V12.4M10 9.5V12.4", 1.7);
      p.box("#8fb4ff", 1, 0.4, 12, 10.6, 3.8, "#6690ea", 4);
      p.line("#c3d7ff", "M4 2.4H8", 0.9);
    },
  },
  table: {
    w: 48,
    h: 36,
    dx: 0,
    dy: -2,
    deep: 2,
    paint: (p) => {
      woodenTop(p, 48, 2, 28, 33.4);
      p.line(WOOD.grain, "M4 20.5H12M33 6H43M36 21H43", 0.8);
      p.path(WHITE, "M7.4 9.6L15.8 8.4L17 16.8L8.6 18Z");
      p.line("#b9b3d0", "M9.8 11.6L14.6 10.9M10.1 13.7L14.9 13M10.4 15.8L13.4 15.3", 0.7);
      p.path(WHITE, "M31.6 9.4L40.2 10.4L39.2 18.4L30.6 17.4Z");
      p.path("#ffb59c", "M33 11.4L38.4 12L37.9 15.8L32.5 15.2Z", false);
      p.line("#5b8def", "M26.5 20.5L31.5 21.4", 1.3);
      mug(p, 21, 14.8);
    },
  },
  plant: {
    w: 18,
    h: 30,
    dx: -1,
    dy: -15,
    deep: 1,
    paint: (p) => {
      p.oval(SHADOW, 9.5, 28, 6.8, 1.6, false);
      for (const [d, color] of [
        ["M9 19C2 18 0.6 12 1.2 8.6C6 9.4 9 13 9 19Z", "#4aa863"],
        ["M9 19C16 18 17.4 12 16.8 8.6C12 9.4 9 13 9 19Z", "#4aa863"],
        ["M9 19C3.6 13 4 6 6 3.4C10 6.6 11 13 9 19Z", GREEN],
        ["M9 19C7.8 12 9.6 5 13 1.8C15.4 7 13.6 14.6 9 19Z", "#7fd88a"],
      ])
        p.path(color, d);
      p.line("#4aa863", "M12.4 5C12 9.6 11 13.4 9.6 16.4M6.4 6.6C7.6 9.6 8.4 13 8.6 16", 0.6);
      p.path("#ff9d6e", "M4.4 19H13.6L12.6 27.2Q12.4 28.6 11 28.6H7Q5.6 28.6 5.4 27.2Z");
      p.box("#ffb48c", 3.4, 17, 11.2, 3.6, 1.6);
      p.oval(INK, 7.3, 23.4, 0.55, 0.75, false);
      p.oval(INK, 10.7, 23.4, 0.55, 0.75, false);
      p.line(INK, "M8.3 24.6Q9 25.4 9.7 24.6", 0.5);
    },
  },
  cooler: {
    w: 14,
    h: 34,
    dx: 1,
    dy: -19,
    deep: 1,
    paint: (p) => {
      p.oval(SHADOW, 7, 32.6, 6.6, 1.3, false);
      p.box("#c9ecff", 2, 0.3, 10, 14, 3.6, "#7cc8fa", 8.5);
      p.line("#ffffff", "M4.4 3.4V8", 1.1);
      p.oval("#e8f7ff", 8.6, 8.4, 0.8, 0.8, false);
      p.box(WHITE, 0.3, 12, 13.4, 20.8, 3, "#ddd8ec", 4.5);
      p.flat("#4a4566", 3, 16, 8, 7.4, 1.8);
      p.oval("#6cc4ff", 5.2, 18, 1, 1, false);
      p.oval(RED, 8.8, 18, 1, 1, false);
      p.path("#ffffff", "M5.6 20H8.4L8 23.4H6Z", false);
    },
  },
  counter: {
    w: 64,
    h: 38,
    dx: 0,
    dy: -23,
    deep: 1,
    paint: (p) => {
      p.oval(SHADOW, 32, 36.4, 31, 1.5, false);
      p.box("#8fd0c2", 0.6, 18, 62.8, 18.6, 2.6);
      for (const x of [3, 23, 43]) {
        p.box("#a9e2d5", x, 25.4, 18, 9.4, 2.2);
        p.oval(YELLOW, x + 9, 28.2, 1.2);
      }
      p.box(WHITE, 0, 12, 64, 12, 3, "#e4d9d2", 2.6);
      // The coffee machine, its jug and some mugs.
      p.box("#5d5880", 5, 0.3, 17, 19.6, 3.6, "#4a4566", 4);
      p.flat("#7a749f", 6.8, 1.8, 13.4, 3.4, 1.6);
      p.oval(RED, 9.2, 3.5, 0.9, 0.9, false);
      p.oval("#7fd88a", 12, 3.5, 0.9, 0.9, false);
      p.flat("#2f2b47", 8, 7, 11, 9.6, 2);
      p.path("#8a5238", "M10.4 10.4H16.6L17 14.8Q17 15.8 16 15.8H11Q10 15.8 10 14.8Z");
      p.line("#ffffff", "M11.8 12V14", 0.7);
      mug(p, 26, 19);
      mug(p, 34, 19, YELLOW);
      p.box("#c4c0d8", 44.6, 14, 15.4, 6.4, 2.6);
      p.flat("#9f9aba", 46.4, 15.4, 11.8, 3.4, 1.7);
      p.line(INK, "M52.2 15V9.6Q52.2 7.4 54.4 7.4Q56.2 7.4 56.2 9.4", 2.6);
      p.line("#dcd9ea", "M52.2 14.8V9.6Q52.2 7.4 54.4 7.4Q56.2 7.4 56.2 9.2", 1.3);
    },
  },
  fridge: {
    w: 18,
    h: 44,
    dx: 1,
    dy: -29,
    deep: 1,
    paint: (p) => {
      p.oval(SHADOW, 9, 42.4, 8.6, 1.4, false);
      p.box("#ffb9c0", 0.3, 0.3, 17.4, 42.2, 4.4, "#f294a0", 4);
      p.flat("#ffd6da", 2.4, 2.2, 7, 1.5, 0.7);
      p.line(INK, "M0.8 16H17.2");
      p.line(INK, "M3.8 8.6V13M3.8 19.4V26.6", 1.9);
      p.line("#ffffff", "M3.8 8.8V12.8M3.8 19.6V26.4", 0.8);
      p.path(RED, "M11 9.6C8.6 7.8 9.4 5.6 11 6.6C12.6 5.6 13.4 7.8 11 9.6Z");
      p.path(WHITE, "M8.6 21L14 20.4L14.6 26.4L9.2 27Z");
      p.oval(YELLOW, 11.5, 23.6, 1.3, 1.3, false);
    },
  },
  shelf: {
    w: 32,
    h: 44,
    dx: 0,
    dy: -29,
    deep: 1,
    paint: (p) => {
      p.oval(SHADOW, 16, 42.4, 15, 1.5, false);
      p.box(WOOD.top, 0.3, 0.3, 31.4, 42.2, 3.4, WOOD.front, 3);
      const spines = [RED, "#6cb4ff", YELLOW, "#7fd88a", "#c79bf2", "#ffa26b", WHITE];
      for (const [row, y] of [3.4, 15.8, 28.2].entries()) {
        p.flat("#8a5238", 2.6, y, 26.8, 10.8, 1.6);
        for (let i = 0; i < 8; i++) {
          const x = 3.4 + i * 3.2;
          if (row === 1 && i > 5) continue;
          const tall = 7.4 + ((i * 5 + row) % 3);
          p.box(spines[(i * 3 + row) % spines.length], x, y + 10.8 - tall, 3.2, tall, 0.8);
        }
      }
      // A cactus among the books.
      p.path(GREEN, "M24 23.4V20.6Q25.6 17.6 27.2 20.6V23.4Z");
      p.box("#ffb48c", 23, 23, 5.2, 3.6, 1);
    },
  },
  hearth: {
    w: 48,
    h: 50,
    dx: 0,
    dy: -35,
    deep: 1,
    paint: (p) => {
      p.oval(SHADOW, 24, 48.4, 23, 1.6, false);
      p.box(STONE.base, 12, -4, 24, 20, 2, STONE.dark, 6);
      p.box(STONE.base, 3.4, 13, 41.2, 35.6, 3);
      for (const [x, y, w] of [
        [5.4, 19, 5],
        [38, 19.6, 4.6],
        [5, 26, 4.2],
        [38.6, 27.4, 4],
        [5.6, 33, 5],
        [38, 35, 4.8],
        [5, 40.4, 4.4],
        [38.4, 42, 4.4],
        [15, 2, 6],
        [26, 4.4, 6.4],
      ])
        p.flat(STONE.light, x, y, w, 3.6, 1.7);
      p.path("#3a2438", "M12 48V31Q12 21 24 21Q36 21 36 31V48Z");
      p.path("#5a3040", "M15.4 47.4V33Q15.4 25 24 25Q32.6 25 32.6 33V47.4Z", false);
      p.box(WOOD.dark, 15, 43.4, 18, 4, 2);
      p.box(WOOD.front, 17.4, 40.8, 13, 3.8, 1.9);
      p.box(WOOD.top, 0, 12, 48, 5.4, 2.4, WOOD.front, 2.2);
      // Two pebbles on the mantel, keeping warm.
      p.path("#fff0d6", "M17.6 12C16.4 6 19.4 2.6 23.6 2.8C28 3 29.6 7 28.4 12Z");
      p.oval(INK, 21.4, 7.6, 0.75, 1.1, false);
      p.oval(INK, 25, 7.6, 0.75, 1.1, false);
      p.path("#ff9d3f", "M29.4 12C28.8 9 30.4 7.6 32.2 7.8C34.4 8 35 10 34.4 12Z");
    },
  },
  sofa: {
    w: 48,
    h: 26,
    dx: 0,
    dy: -10,
    deep: 0,
    paint: (p) => {
      p.oval(SHADOW, 24, 24.6, 23, 1.6, false);
      for (const x of [4, 40]) p.box(WOOD.dark, x, 21.4, 4, 3.8, 1.2);
      p.box("#54bfa6", 2, 0.3, 44, 20, 6);
      p.line("#93e4cf", "M9 2.6H26", 1);
      for (const x of [6, 24]) p.box("#7fdcc4", x, 9.4, 18, 11, 3.4, "#54bfa6", 3.4);
      for (const x of [0.3, 40.2]) p.box("#6bd0b8", x, 6, 7.5, 17.4, 3.6, "#48ab94", 5);
      p.path("#ffd98a", "M9.4 6.2L15.4 5L17 11.2L10.8 12.6Z");
    },
  },
};

/** A mug with its foot at `y`, like the ones people carry. */
export function mug(p: Pen, x: number, y: number, color = RED) {
  p.line(INK, `M${x + 4.6} ${y - 3.4}Q${x + 7} ${y - 2.6} ${x + 4.6} ${y - 1.4}`, 1.6);
  p.line(color, `M${x + 4.6} ${y - 3.4}Q${x + 7} ${y - 2.6} ${x + 4.6} ${y - 1.4}`, 0.6);
  p.box(color, x, y - 5, 5, 5, 1.3);
  p.oval("#7a4a34", x + 2.5, y - 4.3, 1.6, 0.5, false);
}

function paint(w: number, h: number, scale: number, draw: (p: Pen, g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const g = canvas.getContext("2d")!;
  g.scale(scale, scale);
  draw(new Pen(g), g);
  return canvas;
}

/** Canvas pixels to a map pixel: whole, so tiles meet without a gap, and never less than is shown. */
const sharpness = (scale: number) => Math.max(1, Math.min(12, Math.ceil(scale)));
/** Room above a piece for what sticks out of the top. */
const OVER = 5;
const painted = new Map<string, HTMLCanvasElement>();

export function drawPiece(g: CanvasRenderingContext2D, name: PropName, x: number, y: number, scale: number) {
  const { w, h, dx, dy, paint: draw } = PIECES[name];
  const key = `${name}${sharpness(scale)}`;
  let canvas = painted.get(key);
  if (!canvas) {
    canvas = paint(w, h + OVER, sharpness(scale), (p, page) => {
      page.translate(0, OVER);
      draw(p);
    });
    painted.set(key, canvas);
  }
  g.drawImage(canvas, x * TILE + dx, y * TILE + dy - OVER, w, h + OVER);
}

const mix = (color: string, amount: number, other: string) => `color-mix(in srgb, ${color} ${amount}%, ${other})`;

/** Each team has a floor of its own: boards, checks, carpet or tiles, in a hint of the team's colour. */
function ground(p: Pen, style: number, tint: string, x: number, y: number) {
  const [px, py] = [x * TILE, y * TILE];
  switch (style % 4) {
    case 0: {
      const seam = mix(tint, 14, "#d9a873");
      p.flat(mix(tint, 12, "#f0c896"), px, py, TILE, TILE);
      if ((x + y) % 3 === 0) p.flat(mix(tint, 12, "#f6d3a6"), px, py, TILE, 8);
      if ((x + 2 * y) % 5 === 0) p.flat(mix(tint, 12, "#eabf8a"), px, py + 8, TILE, 8);
      p.flat(seam, px, py + 7.6, TILE, 0.6);
      p.flat(seam, px, py + 15.4, TILE, 0.6);
      if (x % 3 === 0) p.flat(seam, px + 4, py, 0.6, 8);
      if (x % 3 === 1) p.flat(seam, px + 11, py + 8, 0.6, 8);
      break;
    }
    case 1:
      p.flat(mix(tint, 18, "#fbf3e8"), px, py, TILE, TILE);
      if ((x + y) % 2) p.flat(mix(tint, 34, "#efe4d8"), px, py, TILE, TILE);
      break;
    case 2:
      p.flat(mix(tint, 34, "#cfc8e6"), px, py, TILE, TILE);
      p.oval(mix(tint, 26, "#e4dff3"), px + 4, py + 4, 1.1, 1.1, false);
      p.oval(mix(tint, 26, "#e4dff3"), px + 12, py + 12, 1.1, 1.1, false);
      break;
    default:
      p.flat(mix(tint, 22, "#d8cbc6"), px, py, TILE, TILE);
      for (const [ox, oy] of [
        [0, 0],
        [8, 0],
        [0, 8],
        [8, 8],
      ])
        p.flat(
          mix(tint, (x * 2 + y + ox / 8 + oy) % 5 ? 16 : 24, "#f0e6df"),
          px + ox + 0.4,
          py + oy + 0.4,
          7.2,
          7.2,
          1.8,
        );
  }
}

/** A window with curtains, and the weather of the hour in it. */
function pane(p: Pen, x: number, y: number, tint: string, hour: number) {
  const day = hour >= 7 && hour < 17;
  const night = hour < 5 || hour >= 20;
  p.box(WHITE, x, y, 34, 20, 4);
  p.flat(day ? "#9adcff" : night ? "#3b3f7d" : "#ffb583", x + 2.4, y + 2.4, 29.2, 15.2, 2.4);
  if (day) {
    p.path(
      "#ffffff",
      `M${x + 9} ${y + 12}q-2.6 0 -2.2-2.2q.6-1.8 2.4-1.4q1-2.6 3.6-1.2q2.8-.2 2.4 2.4q1.8 2.4-1 2.4Z`,
      false,
    );
    p.path("#ffffff", `M${x + 21.4} ${y + 8.4}q-2 0-1.6-1.6q.8-1.6 2.4-.8q1.6-1.4 2.8.4q1.6 1.8-.4 2Z`, false);
  } else if (night) {
    p.oval("#ffeeb0", x + 23.4, y + 7.2, 2.6, 2.6, false);
    p.oval("#3b3f7d", x + 24.6, y + 6.4, 2.2, 2.2, false);
    for (const [sx, sy] of [
      [8, 6],
      [12.6, 11.4],
      [20, 13],
    ])
      p.oval("#fff6d0", x + sx, y + sy, 0.55, 0.55, false);
  } else p.oval("#fff0b8", x + 22.6, y + 13.4, 3.6, 3.6, false);
  p.flat(WHITE, x + 16.2, y + 2, 1.6, 16);
  for (const [at, away] of [
    [x + 1.4, 1],
    [x + 32.6, -1],
  ])
    p.path(
      mix(tint, 62, "#ffffff"),
      `M${at} ${y + 1.2}h${7 * away}q${-0.4 * away} 7 ${-5.4 * away} 11.4h${-1.6 * away}Z`,
    );
  p.line(INK, `M${x - 0.6} ${y + 1.2}H${x + 34.6}`, 1.5);
  p.box(WHITE, x - 1.6, y + 18.4, 37.2, 3.4, 1.5);
}

/** Everything that never moves, painted once: floors, walls, windows and rugs. */
export function paintShell(plan: OfficePlan, colors: Map<string, string>, scale: number): HTMLCanvasElement {
  const { w, h, floor } = plan;
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && floor[y * w + x] === 1;
  // Whatever the zoom, no more than about 60 MB of floor.
  const most = Math.max(1, Math.floor(Math.sqrt(16e6 / (w * h * TILE * TILE))));
  return paint(w * TILE, h * TILE, Math.min(most, sharpness(scale)), (p, g) => {
    p.box("#fff6e9", 0, 0, w * TILE, h * TILE, 9);
    const tiles: [number, number][] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) tiles.push([x, y]);
    const faces = plan.rooms.flatMap((room) =>
      Array.from({ length: room.w }, (_, i) => room.x + i)
        .filter((x) => !at(x, room.y - 1))
        .map((x) => ({ room, x: x * TILE, y: (room.y - BAND + 1) * TILE })),
    );
    // One line round floor and walls together: ink behind them all, then each on top.
    const inside = new Path2D();
    for (const [x, y] of tiles) inside.rect(x * TILE, y * TILE, TILE, TILE);
    for (const { x, y } of faces) inside.rect(x, y, TILE, 2 * TILE);
    g.strokeStyle = INK;
    g.lineWidth = 2.2;
    g.stroke(inside);

    for (const [x, y] of tiles) {
      const room =
        plan.rooms.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y < r.y + r.d) ??
        plan.rooms.find((r) => x >= r.x && x < r.x + r.w && y < r.y)!;
      if (room.id === KITCHEN) p.flat((x + y) % 2 ? "#fff3df" : "#f6dcc0", x * TILE, y * TILE, TILE, TILE);
      else ground(p, plan.rooms.indexOf(room), colors.get(room.id) ?? "#8fb8c9", x, y);
    }
    for (const [x, y] of tiles) {
      if (!at(x - 1, y)) p.flat("rgb(42 32 64 / 0.09)", x * TILE, y * TILE, 3, TILE);
      if (!at(x, y - 1)) p.flat("rgb(42 32 64 / 0.12)", x * TILE, y * TILE, TILE, 4);
    }
    for (const { room, x, y } of faces) {
      const tint = colors.get(room.id) ?? "#ffb48c";
      p.flat(mix(tint, 26, "#fff4e6"), x, y, TILE, 32);
      p.flat(mix(tint, 34, "#fff4e6"), x + 4, y, 4, 32);
      p.flat(mix(tint, 34, "#fff4e6"), x + 12, y, 4, 32);
      p.flat(mix(tint, 72, "#ffffff"), x, y, TILE, 2.4);
      p.flat("#fffaf2", x, y + 24, TILE, 8);
      p.flat("#e8dccf", x, y + 29.4, TILE, 2.6);
      p.flat(INK, x, y + 23.6, TILE, 0.6);
      p.flat(INK, x, y + 31.2, TILE, 0.8);
      if (at(x / TILE - 1, room.y - 1)) p.flat(INK, x - 0.6, y, 1.1, 32);
    }

    const hour = new Date().getHours();
    const beam =
      hour >= 7 && hour < 17
        ? "rgb(255 252 230 / 0.32)"
        : hour >= 5 && hour < 20
          ? "rgb(255 200 140 / 0.26)"
          : "rgb(130 140 240 / 0.12)";
    for (const room of plan.rooms) {
      if (room.id === KITCHEN) continue;
      const tint = colors.get(room.id) ?? "#ffb48c";
      // Windows, over the middle of the room and clear of its sign and any doorway.
      const count = Math.max(1, Math.floor((room.w - 4) / 6));
      for (let i = 0; i < count; i++) {
        const x = Math.round((room.x + 2 + ((room.w - 2) * (i + 0.5)) / count) * TILE) - 17;
        const tall = plan.props.some(
          (q) => q.y === room.y && q.name !== "desk" && q.x * TILE < x + 38 && (q.x + 2) * TILE > x - 4,
        );
        if (tall) continue;
        pane(p, x, (room.y - BAND) * TILE + 18, tint, hour);
        // What comes in through it, lying across the floor.
        for (const side of [3, 18.4]) p.path(beam, `M${x + side} ${room.y * TILE}h13l15 44h-13Z`, false);
      }
    }
    for (const prop of plan.props) {
      if (prop.name !== "table" && prop.name !== "sofa") continue;
      const room = plan.rooms.find((r) => prop.x >= r.x && prop.x < r.x + r.w && prop.y >= r.y && prop.y < r.y + r.d)!;
      const tint = room.id === KITCHEN ? "#ff9d6e" : (colors.get(room.id) ?? "#8fb8c9");
      const [x, y] = [prop.x * TILE - 18, prop.y * TILE - 14];
      p.box(mix(tint, 62, "#ffffff"), x, y, 84, 60, 12);
      p.flat(mix(tint, 22, "#ffffff"), x + 4, y + 4, 76, 52, 9);
      p.flat(mix(tint, 42, "#ffffff"), x + 6.4, y + 6.4, 71.2, 47.2, 7.4);
    }
  });
}
