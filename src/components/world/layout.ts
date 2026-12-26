/** Where everything in the office stands. Plain numbers in metres: x to the right, z toward the viewer. */
export interface Point {
  x: number;
  z: number;
}

export interface RoomPlan {
  id: string;
  /** Centre of the room. */
  x: number;
  z: number;
  w: number;
  d: number;
  desks: Point[];
  /** The open floor in front of the desks. */
  play: { left: number; right: number; back: number; front: number };
  table: Point;
}

const DESK_W = 1.7;
const DESK_D = 1.75;
const PLAY_D = 3.3;
const PER_ROW = 4;
const MARGIN = 0.5;
const GAP = 0.7;
/** Room between rows, so a front wall does not hide the people behind it. */
const HALL = 1.3;
/** How far behind its desk a chair is. */
export const SEAT = 0.5;
const TABLE_ROOM = 2.9;

export function planOffice(rooms: { id: string; people: number }[]): RoomPlan[] {
  const columns = Math.max(1, Math.round(Math.sqrt(rooms.length)));
  const sized = rooms.map(({ id, people }) => {
    const across = Math.min(PER_ROW, Math.max(1, people));
    const rows = Math.max(1, Math.ceil(people / PER_ROW));
    return { id, people, across, rows, w: Math.max(6, across * DESK_W + 2 * MARGIN), d: rows * DESK_D + 0.9 + PLAY_D };
  });
  const plans: RoomPlan[] = [];
  let z = 0;
  for (let start = 0; start < sized.length; start += columns) {
    const row = sized.slice(start, start + columns);
    const depth = Math.max(...row.map((r) => r.d));
    const width = row.reduce((sum, r) => sum + r.w, 0) + GAP * (row.length - 1);
    let left = -width / 2;
    for (const r of row) {
      const x = left + r.w / 2;
      const back = z;
      const desks = Array.from({ length: r.people }, (_, i) => {
        const inRow = Math.min(r.across, r.people - Math.floor(i / PER_ROW) * PER_ROW);
        return {
          x: x + ((i % PER_ROW) - (inRow - 1) / 2) * DESK_W,
          z: back + 1.35 + Math.floor(i / PER_ROW) * DESK_D,
        };
      });
      const front = back + depth;
      const play = {
        left: left + MARGIN,
        right: left + r.w - MARGIN,
        back: back + r.rows * DESK_D + 0.75,
        front: front - 0.45,
      };
      plans.push({
        id: r.id,
        x,
        z: back + depth / 2,
        w: r.w,
        d: depth,
        desks,
        play,
        table: { x: play.right - TABLE_ROOM / 2 + 0.1, z: (play.back + play.front) / 2 + 0.25 },
      });
      left += r.w + GAP;
    }
    z += depth + HALL;
  }
  // Centre the whole floor on the origin.
  const shift = (z - HALL) / 2;
  for (const p of plans) {
    p.z -= shift;
    p.table.z -= shift;
    p.play.back -= shift;
    p.play.front -= shift;
    for (const d of p.desks) d.z -= shift;
  }
  return plans;
}

export const seatAt = (desk: Point): Point => ({ x: desk.x, z: desk.z - SEAT });

/** Standing places round the table, the one who called the meeting at the back. */
export function tablePlace(table: Point, index: number, count: number): Point & { face: number } {
  const spread =
    count <= 1 ? 0 : index === 0 ? 0 : (index % 2 ? -1 : 1) * (count === 2 ? 1.15 : 1.35) * Math.ceil(index / 2);
  const angle = Math.PI + Math.max(-2.3, Math.min(2.3, spread));
  const x = table.x + Math.sin(angle) * 1.02;
  const z = table.z + Math.cos(angle) * 1.02;
  return { x, z, face: Math.atan2(table.x - x, table.z - z) };
}

/** The open floor left of the table, where people play. */
export function playground(room: RoomPlan) {
  return { ...room.play, right: room.play.right - TABLE_ROOM };
}

/** A way from one place to another that goes round the desks, through the aisles. */
export function route(room: RoomPlan, from: Point, to: Point): Point[] {
  const hall = room.play.back;
  const path: Point[] = [];
  const amongDesks = (p: Point) => p.z < hall - 0.05;
  const aisle = (p: Point) => {
    const lanes = room.desks.flatMap((d) => [d.x - DESK_W / 2, d.x + DESK_W / 2]);
    return lanes.reduce((best, x) => (Math.abs(x - p.x) < Math.abs(best - p.x) ? x : best), lanes[0] ?? p.x);
  };
  if (amongDesks(from) && amongDesks(to) && Math.hypot(from.x - to.x, from.z - to.z) < 0.3) return [to];
  if (amongDesks(from)) path.push({ x: aisle(from), z: from.z }, { x: aisle(from), z: hall });
  if (amongDesks(to)) path.push({ x: aisle(to), z: hall }, { x: aisle(to), z: to.z });
  path.push(to);
  return path;
}
