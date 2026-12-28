/** Where everything in the office stands. A grid of 16-pixel tiles: x to the right, y toward the viewer. */
export const TILE = 16;
/** The wall across the top of a row of rooms: its cap, then two tiles of face. */
export const BAND = 3;
/** Open floor along the front of every row, so people can get from room to room. */
const HALL = 1;
const DESK_W = 4;
const DESK_D = 4;
const WALL = 1;
export const KITCHEN = "kitchen";

export type Direction = "up" | "down" | "left" | "right";

export interface Point {
  x: number;
  y: number;
}

/** A tile where somebody can be, and how they are when they get there. */
export interface Spot extends Point {
  face: Direction;
  sit?: boolean;
  kind: "desk" | "table" | "ask" | "coffee" | "sofa" | "water" | "look" | "stroll";
}

export type PropName =
  "desk" | "chair" | "table" | "plant" | "cooler" | "counter" | "fridge" | "shelf" | "hearth" | "sofa";

export interface Prop extends Point {
  name: PropName;
}

export interface RoomPlan {
  id: string;
  /** The floor inside the walls. */
  x: number;
  y: number;
  w: number;
  d: number;
  /** One seat for each person, facing their screen. */
  seats: Spot[];
  /** Places round the meeting table, whoever called the meeting first. */
  table: Spot[];
  /** Things to do with nothing to do. */
  fun: Spot[];
}

export interface OfficePlan {
  w: number;
  h: number;
  rooms: RoomPlan[];
  props: Prop[];
  /** Tiles with floor, by y * w + x. */
  floor: Uint8Array;
  /** Tiles a person can walk across. */
  open: Uint8Array;
}

/**
 * Rooms side by side in rows, joined by a hall, with a kitchen everybody shares.
 * `wide` is one long room instead, at least that many tiles across, to look into from outside.
 */
export function planOffice(people: { id: string; people: number }[], wide = 0): OfficePlan {
  const perRow = wide ? 6 : 4;
  const sized = people.map((r) => ({
    ...r,
    w: Math.max(10, Math.min(perRow, r.people) * DESK_W + 2),
    d: Math.max(1, Math.ceil(r.people / perRow)) * DESK_D + 3 + HALL,
  }));
  if (!wide) sized.push({ id: KITCHEN, people: 0, w: 14, d: 8 });
  const across = (row: typeof sized) => row.reduce((sum, r) => sum + r.w, 0) + WALL * (row.length - 1);
  // However many rows make the floor closest to the shape of a window.
  const shape = (rows: (typeof sized)[]) =>
    Math.max(
      Math.max(...rows.map(across)) / 1.5,
      rows.reduce((sum, row) => sum + BAND + Math.max(...row.map((r) => r.d)), 0),
    );
  const rows = Array.from({ length: wide ? 1 : sized.length }, (_, n) =>
    Array.from({ length: n + 1 }, (_, i) =>
      sized.slice(Math.round((i * sized.length) / (n + 1)), Math.round(((i + 1) * sized.length) / (n + 1))),
    ),
  ).reduce((best, next) => (shape(next) < shape(best) ? next : best));
  const inside = Math.max(wide, ...rows.map(across));
  const depths = rows.map((row) => Math.max(...row.map((r) => r.d)));
  const w = inside + 2 * WALL;
  const h = depths.reduce((sum, d) => sum + d + BAND, 0) + WALL;
  const plan: OfficePlan = { w, h, rooms: [], props: [], floor: new Uint8Array(w * h), open: new Uint8Array(w * h) };
  const fill = (grid: Uint8Array, x: number, y: number, width: number, depth: number, value: number) => {
    for (let j = y; j < y + depth; j++) grid.fill(value, j * w + x, j * w + x + width);
  };
  const put = (name: PropName, x: number, y: number, width: number, depth: number) => {
    plan.props.push({ name, x, y });
    fill(plan.open, x, y, width, depth, 0);
  };

  let y = 0;
  rows.forEach((row, n) => {
    const d = depths[n];
    y += BAND;
    fill(plan.floor, WALL, y, inside, d, 1);
    // A doorway through the wall to the row behind.
    if (n) fill(plan.floor, WALL, y - BAND, 2, BAND, 1);
    let x = WALL;
    let spare = inside - across(row);
    row.forEach((r, i) => {
      const extra = Math.ceil(spare / (row.length - i));
      spare -= extra;
      const room: RoomPlan = { id: r.id, x, y, w: r.w + extra, d, seats: [], table: [], fun: [] };
      if (i < row.length - 1) fill(plan.floor, x + room.w, y, WALL, d - HALL, 0);
      plan.rooms.push(room);
      x += room.w + WALL;
    });
    y += d;
  });
  plan.open.set(plan.floor);

  for (const room of plan.rooms) {
    if (room.id === KITCHEN) {
      kitchen(room, put);
      continue;
    }
    const count = sized.find((r) => r.id === room.id)!.people;
    const desks = Math.min(perRow, Math.max(1, count));
    const left = room.x + 2 + Math.floor((room.w - 2 - desks * DESK_W) / 2);
    for (let i = 0; i < count; i++) {
      const dx = left + (i % perRow) * DESK_W;
      const dy = room.y + Math.floor(i / perRow) * DESK_D;
      put("desk", dx, dy, 3, 2);
      put("chair", dx + 1, dy + 2, 1, 1);
      room.seats.push({ x: dx + 1, y: dy + 2, face: "up", sit: true, kind: "desk" });
    }
    const tx = room.x + Math.floor(room.w / 2);
    const ty = room.y + Math.max(1, Math.ceil(count / perRow)) * DESK_D;
    put("table", tx, ty, 3, 2);
    room.table = (
      [
        [-1, 0, "right"],
        [3, 0, "left"],
        [1, -1, "down"],
        [1, 2, "up"],
        [0, -1, "down"],
        [2, -1, "down"],
        [0, 2, "up"],
        [2, 2, "up"],
        [-1, 1, "right"],
        [3, 1, "left"],
      ] as const
    ).map(([ox, oy, face]) => ({ x: tx + ox, y: ty + oy, face, kind: "table" }));
    if (wide) {
      // Something to see and do on either side of the desks.
      const things = [
        ["plant", 1, "water"],
        ["shelf", 2, "look"],
        ["cooler", 1, "coffee"],
      ] as const;
      for (let i = 0; i < 12; i++) {
        const [name, width, kind] = things[i % 3];
        const x = i % 2 ? left + desks * DESK_W + 1 + (i >> 1) * 5 : left - 4 - (i >> 1) * 5;
        if (x < room.x || x + width > room.x + room.w) continue;
        put(name, x, room.y, width, 1);
        room.fun.push({ x, y: room.y + 1, face: "up", kind });
      }
      continue;
    }
    // The left strip is kept clear at the back: that is where a doorway may be.
    put("plant", room.x, ty, 1, 1);
    room.fun.push({ x: room.x, y: ty + 1, face: "up", kind: "water" });
    if (left + desks * DESK_W < room.x + room.w) {
      const cx = room.x + room.w - 1;
      put("cooler", cx, room.y, 1, 1);
      room.fun.push({ x: cx, y: room.y + 1, face: "up", kind: "coffee" });
    }
  }
  return plan;
}

function kitchen(room: RoomPlan, put: (name: PropName, x: number, y: number, w: number, d: number) => void) {
  const x = room.x + Math.floor((room.w - 14) / 2);
  const { y } = room;
  const look = (dx: number, kind: Spot["kind"] = "look") => room.fun.push({ x: x + dx, y: y + 1, face: "up", kind });
  put("counter", x + 2, y, 4, 1);
  look(2, "coffee");
  look(4);
  put("fridge", x + 6, y, 1, 1);
  look(6);
  put("shelf", x + 8, y, 2, 1);
  look(8);
  put("hearth", x + 11, y, 3, 1);
  look(11);
  look(13);
  put("sofa", x + 4, y + 4, 3, 1);
  for (const dx of [4, 5, 6]) room.fun.push({ x: x + dx, y: y + 4, face: "down", sit: true, kind: "sofa" });
  put("plant", x + 8, y + 4, 1, 1);
  room.fun.push({ x: x + 8, y: y + 5, face: "up", kind: "water" });
}

/** The shortest way between two tiles. Chairs and sofas can be left and reached, but not crossed. */
export function route({ w, open }: Pick<OfficePlan, "w" | "open">, from: Point, to: Point): Point[] | undefined {
  const start = from.y * w + from.x;
  const goal = to.y * w + to.x;
  const cameFrom = new Int32Array(open.length).fill(-1);
  cameFrom[start] = start;
  const queue = [start];
  for (let i = 0; i < queue.length && cameFrom[goal] < 0; i++) {
    const at = queue[i];
    // The edge of the plan is always wall, so a step can never wrap round to the next row.
    for (const next of [at - w, at + w, at - 1, at + 1]) {
      if (next < 0 || next >= open.length || cameFrom[next] >= 0 || (!open[next] && next !== goal)) continue;
      cameFrom[next] = at;
      queue.push(next);
    }
  }
  if (cameFrom[goal] < 0) return undefined;
  const path: Point[] = [];
  for (let at = goal; at !== start; at = cameFrom[at]) path.push({ x: at % w, y: Math.floor(at / w) });
  return path.reverse();
}

/** CSS pixels to a map pixel. Below the least, faces are hard to tell apart: a big office scrolls instead. */
export const ZOOM = { least: 0.8, most: 6 };
/** The zoom that shows it all, rounded down to whole screen pixels when that costs next to nothing. */
export function fit(width: number, height: number, w: number, h: number, ratio: number): number {
  const all = Math.min(width / w, height / h);
  const even = Math.floor(all * ratio) / ratio;
  return Math.max(ZOOM.least, Math.min(ZOOM.most, even > all * 0.92 ? even : all));
}

/** Centre what fits, and stop at the walls for what does not. */
export function hold(at: number, view: number, size: number, before: number, after: number): number {
  const spare = view - before - after - size;
  if (spare >= 0) return -(before + spare / 2);
  return Math.max(-before, Math.min(size + after - view, at));
}
