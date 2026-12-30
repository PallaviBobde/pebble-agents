import type { Mood } from "@/lib/ui/presence";
import type { Look } from "@/lib/ui/botLook";
import {
  KITCHEN,
  TILE,
  planOffice,
  route,
  type Direction,
  type OfficePlan,
  type Point,
  type RoomPlan,
  type Spot,
} from "./layout";
import { FIRE, INK, PIECES, Pen, SCREEN, drawPiece, mug, paintShell } from "./furniture";
import { drawPerson, type Action } from "./person";

/** Someone in the office, and what they are up to. The caller keeps `mood` and `table` current. */
export interface Resident {
  id: string;
  look: Look;
  mood: Mood;
  /** Their place at the meeting table, when they are in a hand-off. */
  table?: { index: number };
}

export interface OfficeRoom {
  id: string;
  color: string;
  people: Resident[];
}

/** Map pixels a second. */
const WALK = 42;
const RUN = 100;
/** You catch up with anyone, even someone running to their desk. */
const CATCH_UP = 135;
/** Close enough to say hello. */
const NEAR = 1.6 * TILE;
/** Seconds of doing something else before going back to their own desk for a while. */
const STAY = { desk: [14, 40], coffee: [5, 8], sofa: [12, 26], water: [4, 6], look: [4, 9], stroll: [2, 6] } as const;
const WORKING = new Set<Mood>(["think", "work", "talk"]);
const { random, hypot } = Math;
const between = ([a, b]: readonly [number, number]) => a + random() * (b - a);

/** Anybody on their feet, or off them. `x` and `y` are where their feet are, in map pixels. */
interface Body {
  look: Look;
  x: number;
  y: number;
  face: Direction;
  path: Point[];
  running: boolean;
  spot: Spot;
}

interface Person extends Body {
  resident: Resident;
  room: RoomPlan;
  desk: Spot;
  ask: Spot;
  /** What they chose to do with nothing to do, and until when. */
  fun: Spot;
  until: number;
  mug: "none" | "hand" | "desk";
  seed: number;
  /** The tile they were on just before this one, which is where a companion walks. */
  here: Point;
  behind: Point;
}

const OPPOSITE: Record<Direction, Direction> = { up: "down", down: "up", left: "right", right: "left" };
const feet = (p: Point): Point => ({ x: (p.x + 0.5) * TILE, y: (p.y + 1) * TILE - 2 });
const tileOf = (b: Point): Point => ({ x: Math.floor(b.x / TILE), y: Math.floor((b.y - 1) / TILE) });

/** The whole floor: rooms, furniture and the people living in it. */
export class Office {
  readonly plan: OfficePlan;
  private readonly people = new Map<string, Person>();
  private readonly colors: Map<string, string>;
  private you?: Body & { beside?: string };
  private shell?: { canvas: HTMLCanvasElement; scale: number };

  constructor(rooms: OfficeRoom[], options: { you?: Look; wide?: number } = {}) {
    this.plan = planOffice(
      rooms.map((r) => ({ id: r.id, people: r.people.length })),
      options.wide,
    );
    this.colors = new Map(rooms.map((r) => [r.id, r.color]));
    rooms.forEach((room, i) => {
      const plan = this.plan.rooms[i];
      room.people.forEach((resident, n) => {
        const desk = plan.seats[n];
        this.people.set(resident.id, {
          ...this.at(desk, resident.look),
          resident,
          room: plan,
          desk,
          ask: { x: desk.x + 1, y: desk.y, face: "down", kind: "ask" },
          fun: desk,
          until: 0,
          mug: "none",
          seed: n * 1.7 + i,
          here: desk,
          behind: desk,
        });
      });
    });
    if (options.you) this.you = this.at(this.doorway(), options.you);
  }

  get size() {
    return { w: this.plan.w * TILE, h: this.plan.h * TILE };
  }

  /** Keep a resident's state current without rebuilding the room. */
  set(resident: Resident) {
    const person = this.people.get(resident.id);
    if (person) person.resident = resident;
  }

  /** Walk over to someone, or back to the door. */
  visit(id: string | undefined) {
    if (this.you) this.you.beside = id;
  }

  /** Where somebody's feet are, in map pixels. */
  where(id: string): Point | undefined {
    const body = id === "you" ? this.you : this.people.get(id);
    return body && { x: body.x, y: body.y };
  }

  /** Move everyone on. Returns whether anybody is on their way somewhere. */
  update(dt: number, time: number): boolean {
    const { you } = this;
    const host = you?.beside ? this.people.get(you.beside) : undefined;
    const near = () => !!you && !!host && hypot(you.x - host.x, you.y - host.y) < NEAR;
    // Met on the way with nothing to do: they stop right there to talk, and stay while you do.
    if (host && dt && near() && host.resident.mood === "idle" && !host.resident.table) {
      if (host.path.length) host.fun = { ...tileOf(host), face: host.face, kind: "stroll" };
      host.until = time + STAY.stroll[1];
    }
    for (const p of this.people.values()) {
      this.go(p, this.wanted(p, dt, time));
      this.walk(p, dt);
      const now = tileOf(p);
      if (now.x !== p.here.x || now.y !== p.here.y) [p.behind, p.here] = [p.here, now];
    }
    if (you) {
      // Go to the person, not to wherever they are headed; then keep them company until they stop.
      const walking = !!host?.path.length;
      if (!host) this.go(you, this.doorway());
      else
        this.go(
          you,
          walking ? { ...host.behind, face: host.face, kind: "stroll" } : this.beside(host.spot, tileOf(you)),
        );
      you.running = !!host || you.path.length > 6;
      this.walk(you, dt, !host ? undefined : walking && near() ? (host.running ? RUN : WALK) : CATCH_UP);
      if (host && !walking && !you.path.length && !host.spot.sit) host.face = OPPOSITE[you.face];
    }
    return !!this.you?.path.length || [...this.people.values()].some((p) => p.path.length > 0);
  }

  private at(spot: Spot, look: Look): Body {
    return { look, ...feet(spot), face: spot.face, path: [], running: false, spot };
  }

  private doorway(): Spot {
    const { x, y, d } = this.plan.rooms[0];
    return { x, y: y + d - 1, face: "down", kind: "stroll" };
  }

  /** The free side of a spot nearest to `from`, facing it. */
  private beside(spot: Spot, from: Point): Spot {
    const { w, open } = this.plan;
    const sides: [number, number, Direction][] = [
      [-1, 0, "right"],
      [1, 0, "left"],
      [0, 1, "up"],
      [0, -1, "down"],
    ];
    const far = ([x, y]: (typeof sides)[number]) => hypot(spot.x + x - from.x, spot.y + y - from.y);
    const free = sides.filter(([x, y]) => open[(spot.y + y) * w + spot.x + x]);
    const [dx, dy, face] = free.sort((a, b) => far(a) - far(b))[0] ?? sides[2];
    return { x: spot.x + dx, y: spot.y + dy, face, kind: "stroll" };
  }

  private wanted(p: Person, dt: number, time: number): Spot {
    const { mood, table } = p.resident;
    // ponytail: ten places at a table, so an eleventh helper shares one. Lengthen the table if packs get that big.
    if (table) return p.room.table[table.index % p.room.table.length];
    if (WORKING.has(mood) || mood === "sleep") return p.desk;
    if (mood === "ask") return p.ask;
    // Good news and bad news are taken standing, wherever they are free to stand.
    if (mood === "done" || mood === "oops") return p.spot.kind === "desk" ? p.ask : p.spot;
    if (!dt) return p.desk;
    // Everybody starts at their desk, and they get up one at a time.
    p.until ||= time + random() * STAY.desk[1];
    if (time > p.until && !p.path.length) {
      p.fun = this.somethingToDo(p);
      p.until = time + between(STAY[p.fun.kind as keyof typeof STAY]);
    }
    return p.fun;
  }

  /** After every outing they go back to their desk for a while. */
  private somethingToDo(p: Person): Spot {
    if (p.fun !== p.desk) return p.desk;
    const kitchen = this.plan.rooms.find((r) => r.id === KITCHEN);
    const taken = new Set([...this.people.values()].map((o) => o.fun));
    const ideas = [...p.room.fun, ...(kitchen?.fun ?? [])].filter((s) => !taken.has(s));
    if (ideas.length && random() < 0.7) return ideas[Math.floor(random() * ideas.length)];
    const { x, y, w, d } = p.room;
    // Not along the front, where their name would cover the sign of the room below.
    for (let tries = 0; tries < 20; tries++) {
      const to = { x: x + Math.floor(random() * w), y: y + Math.floor(random() * (d - 2)) };
      if (this.plan.open[to.y * this.plan.w + to.x]) return { ...to, face: "down", kind: "stroll" };
    }
    return p.desk;
  }

  private go(b: Body, to: Spot) {
    if (b.spot.x === to.x && b.spot.y === to.y) {
      b.spot = to;
      return;
    }
    const person = "resident" in b ? (b as Person) : undefined;
    // Coffee comes back to the desk with them. A mug already there goes along for a refill.
    if (person && person.mug === "hand" && to.kind !== "desk") person.mug = "none";
    if (person && person.mug === "desk" && to.kind === "coffee") person.mug = "none";
    const way = route(this.plan, tileOf(b), to);
    // Already on that tile: step to its middle instead of jumping there.
    b.path = way && !way.length ? [to] : (way ?? []);
    // Work is worth running for. Everything else is a stroll.
    b.running = person ? person.resident.mood !== "idle" && person.resident.mood !== "sleep" : b.path.length > 6;
    b.spot = to;
  }

  /** Spend the whole step, round corners too, so speed never depends on the frame rate. */
  private walk(b: Body, dt: number, speed = b.running ? RUN : WALK) {
    if (!dt) b.path = [];
    let left = dt * speed;
    while (b.path.length && left > 0) {
      const to = feet(b.path[0]);
      const [dx, dy] = [to.x - b.x, to.y - b.y];
      const far = hypot(dx, dy);
      if (far > 0.01) b.face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
      const part = far <= left ? 1 : left / far;
      b.x += dx * part;
      b.y += dy * part;
      left -= far;
      if (part === 1) b.path.shift();
    }
    if (b.path.length) return;
    Object.assign(b, feet(b.spot), { face: b.spot.face });
    if (!("resident" in b)) return;
    const person = b as Person;
    if (b.spot.kind === "coffee") person.mug = "hand";
    else if (b.spot.kind === "desk" && person.mug === "hand") person.mug = "desk";
  }

  private action(p: Person): Action {
    const { mood } = p.resident;
    if (p.path.length) return "walk";
    if (mood === "work") return "type";
    if (mood === "talk" || mood === "think" || mood === "sleep") return mood;
    if (mood === "ask") return "raise";
    if (mood === "done") return "cheer";
    if (mood === "oops") return "sad";
    if (p.spot.kind === "coffee") return "drink";
    if (p.spot.kind === "water") return "water";
    return p.spot.sit ? "sit" : "stand";
  }

  /** Draw the floor in map pixels; the caller has already moved and scaled the page. */
  draw(g: CanvasRenderingContext2D, time: number, selected?: string) {
    const { a, b } = g.getTransform();
    const scale = Math.hypot(a, b);
    // Painted again when it would look soft, or is far finer than anyone can see.
    if (!this.shell || scale > this.shell.scale || scale < this.shell.scale / 3)
      this.shell = { canvas: paintShell(this.plan, this.colors, scale), scale: Math.ceil(scale) };
    const { w, h } = this.size;
    g.imageSmoothingEnabled = true;
    g.drawImage(this.shell.canvas, 0, 0, w, h);
    // Furthest back first, so whoever is nearer is drawn over them.
    const layers: { y: number; draw: () => void }[] = this.plan.props.map(({ name, x, y }) => {
      const { dx, dy, deep } = PIECES[name];
      return {
        y: (y + deep) * TILE - 4,
        draw: () => {
          drawPiece(g, name, x, y, scale);
          if (name === "hearth") fire(g, x * TILE + dx + FIRE.x, y * TILE + dy + FIRE.y, time);
        },
      };
    });
    for (const p of this.people.values()) {
      const seated = !p.path.length && p.spot.sit;
      layers.push({ y: p.y, draw: () => this.drawResident(g, p, time, selected === p.resident.id) });
      const [dx, dy] = [(p.desk.x - 1) * TILE + PIECES.desk.dx, (p.desk.y - 2) * TILE + PIECES.desk.dy];
      const on = seated && p.spot === p.desk && WORKING.has(p.resident.mood);
      layers.push({
        y: p.desk.y * TILE - 3,
        draw: () => {
          if (on) screen(g, dx + SCREEN.x, dy + SCREEN.y, time + p.seed, p.resident.mood);
          if (p.mug === "desk") mug(new Pen(g), dx + 35, dy + 24);
        },
      });
    }
    const you = this.you;
    if (you) {
      const action = you.path.length ? "walk" : you.beside ? "listen" : "stand";
      layers.push({ y: you.y, draw: () => drawPerson(g, you.look, you.x, you.y, you.face, action, time) });
    }
    for (const layer of layers.sort((a, b) => a.y - b.y)) layer.draw();
  }

  private drawResident(g: CanvasRenderingContext2D, p: Person, time: number, selected: boolean) {
    const seated = !p.path.length && p.spot.sit;
    const y = p.y + (seated ? (p.spot.kind === "sofa" ? -3 : 3) : 0);
    if (selected || (!p.path.length && WORKING.has(p.resident.mood))) {
      g.fillStyle = selected ? "rgb(79 141 245 / 0.4)" : "rgb(120 220 235 / 0.28)";
      g.beginPath();
      g.ellipse(p.x, y - 8, 17, 14, 0, 0, Math.PI * 2);
      g.fill();
    }
    const action = this.action(p);
    const carry = action === "walk" && p.mug === "hand" ? "mug" : undefined;
    // Turned round from the desk with nothing to do, so a face means free and a back means busy.
    const away = seated && p.spot === p.desk && !WORKING.has(p.resident.mood);
    drawPerson(g, p.look, p.x, y, away ? "down" : p.face, action, time + p.seed, carry);
  }
}

/** Lines of work going by on a screen that is really in use. */
function screen(g: CanvasRenderingContext2D, x: number, y: number, time: number, mood: Mood) {
  const { w, h } = SCREEN;
  g.save();
  g.beginPath();
  g.roundRect(x, y, w, h, 1.6);
  g.fillStyle = "#4f8df5";
  g.fill();
  g.clip();
  const past = time * (mood === "work" ? 5 : 2);
  const row = Math.floor(past);
  for (let i = 0; i < 6; i++) {
    const n = row + i;
    g.fillStyle = n % 3 ? "#dcebff" : "#ffe08a";
    g.beginPath();
    g.roundRect(x + 1.6 + (n % 2) * 2, y + (i - past + row) * 2.2, 4 + ((n * 7) % 8), 1.1, 0.55);
    g.fill();
  }
  g.restore();
}

/** Flames, sparks and the light they throw on the floor. */
function fire(g: CanvasRenderingContext2D, x: number, y: number, time: number) {
  g.fillStyle = `rgb(255 170 90 / ${0.18 + 0.03 * Math.sin(time * 7)})`;
  g.beginPath();
  g.ellipse(x, y + 16, 40, 16, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 0.7;
  for (const [color, size] of [
    ["#ff6b4a", 1],
    ["#ffa53d", 0.68],
    ["#ffe27a", 0.38],
  ] as const) {
    // Each flame leans and stretches in its own time.
    const lean = Math.sin(time * 5 + size * 9) * 1.6;
    const tall = (15 + Math.sin(time * 8 + size * 5) * 1.8) * size;
    const wide = 7.5 * size;
    g.beginPath();
    g.moveTo(x - wide, y - 3 * size);
    g.quadraticCurveTo(x - wide, y - tall * 0.6, x + lean, y - tall);
    g.quadraticCurveTo(x + wide, y - tall * 0.6, x + wide, y - 3 * size);
    g.quadraticCurveTo(x, y + 4 * size, x - wide, y - 3 * size);
    g.fillStyle = color;
    g.fill();
    if (size === 1) g.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const t = (time * 0.7 + i * 0.37) % 1;
    g.fillStyle = `rgb(255 200 110 / ${1 - t})`;
    g.beginPath();
    g.arc(x + Math.sin(i * 9 + t * 5) * 7, y - 6 - t * 13, 0.7, 0, Math.PI * 2);
    g.fill();
  }
}
