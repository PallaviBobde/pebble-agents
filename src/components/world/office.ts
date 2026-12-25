import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Mood } from "@/lib/ui/presence";
import type { Look } from "@/lib/ui/botLook";
import { Character, type Action } from "./character";
import { planOffice, playground, route, seatAt, tablePlace, type Point, type RoomPlan } from "./layout";
import { light } from "./stage";

/** Someone in the office, and what they are up to. The caller keeps `mood` and `table` current. */
export interface Resident {
  id: string;
  look: Look;
  mood: Mood;
  /** Their place at the meeting table, when they are in a hand-off. */
  table?: { index: number; count: number };
}

export interface OfficeRoom {
  id: string;
  color: string;
  people: Resident[];
}

type Place = "desk" | "table" | "front" | "free" | "nap" | "you";
type Pastime = "wander" | "kick" | Action;

const PASTIMES: Pastime[] = ["wander", "wander", "kick", "kick", "kick", "dance", "hop", "wave", "sit", "stretch"];
const WALL = 1.25;
const WALK = 0.95;
const RUN = 2.7;
const { hypot, atan2, random, max, min, PI } = Math;
const between = (a: number, b: number) => a + random() * (b - a);

interface Person {
  resident: Resident;
  body: Character;
  room: RoomPlan;
  desk: Point;
  place: Place;
  placeKey: string;
  path: Point[];
  running: boolean;
  face: number;
  pastime: Pastime;
  until: number;
}

interface Ball {
  mesh: THREE.Mesh;
  room: RoomPlan;
  vx: number;
  vz: number;
  vy: number;
}

const matte = (color: THREE.ColorRepresentation, roughness = 0.85) =>
  new THREE.MeshStandardMaterial({ color, roughness });

/** The whole floor: rooms, furniture and the people living in it. */
export class Office {
  readonly scene = new THREE.Scene();
  readonly plans: RoomPlan[];
  private readonly people = new Map<string, Person>();
  private readonly balls: Ball[] = [];
  private readonly screens = new Map<string, THREE.MeshStandardMaterial>();
  private you?: { body: Character; at: Point; path: Point[]; face: number; beside?: string };

  constructor(rooms: OfficeRoom[], you?: Look, layers = 9) {
    this.plans = planOffice(rooms.map((r) => ({ id: r.id, people: r.people.length })));
    const size = this.size();
    light(this.scene, max(size.w, size.d) / 2 + 2);
    rooms.forEach((room, i) => {
      const plan = this.plans[i];
      this.furnish(room, plan);
      room.people.forEach((resident, n) => {
        const desk = plan.desks[n];
        const body = new Character(resident.look, layers);
        const ground = playground(plan);
        body.root.position.set(between(ground.left, ground.right), 0, between(ground.back, ground.front));
        this.scene.add(body.root);
        this.people.set(resident.id, {
          resident,
          body,
          room: plan,
          desk,
          place: "free",
          placeKey: "",
          path: [],
          running: false,
          face: 0,
          pastime: "wander",
          until: 0,
        });
      });
    });
    if (you && this.plans[0]) {
      const body = new Character(you, layers);
      const at = this.doorway(this.plans[0]);
      body.root.position.set(at.x, 0, at.z);
      this.scene.add(body.root);
      this.you = { body, at, path: [], face: PI };
    }
  }

  size() {
    const left = min(...this.plans.map((p) => p.x - p.w / 2));
    const right = max(...this.plans.map((p) => p.x + p.w / 2));
    const back = min(...this.plans.map((p) => p.z - p.d / 2));
    const front = max(...this.plans.map((p) => p.z + p.d / 2));
    return { w: right - left, d: front - back };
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

  /** Just above a head, for a name or a speech bubble. */
  above(id: string, out: THREE.Vector3): boolean {
    const body = id === "you" ? this.you?.body : this.people.get(id)?.body;
    if (!body) return false;
    out.copy(body.root.position).setY(1.34);
    return true;
  }

  update(dt: number, time: number) {
    for (const p of this.people.values()) this.live(p, dt, time);
    for (const ball of this.balls) this.roll(ball, dt);
    this.keepApart();
    if (this.you) this.follow(dt, time);
  }

  private doorway(room: RoomPlan): Point {
    return { x: room.play.left + 0.2, z: room.play.front };
  }

  private live(p: Person, dt: number, time: number) {
    const { mood, table } = p.resident;
    const place: Place = table
      ? "table"
      : mood === "think" || mood === "work" || mood === "talk"
        ? "desk"
        : mood === "ask"
          ? "front"
          : mood === "sleep"
            ? "nap"
            : "free";
    const key = place + (table?.index ?? "") + (table?.count ?? "");
    const pos = p.body.root.position;
    if (key !== p.placeKey) {
      const first = !p.placeKey;
      p.placeKey = key;
      p.place = place;
      // Work is worth running for. Everything else is a stroll.
      p.running = place !== "free" && place !== "nap";
      p.path = place === "free" ? [] : route(p.room, pos, this.spot(p));
      p.until = 0;
      if ((first && place !== "free") || !dt) {
        const to = this.spot(p);
        pos.set(to.x, 0, to.z);
        p.path = [];
      }
    }
    if (p.path.length && dt) {
      const to = p.path[0];
      const speed = p.running ? RUN : WALK;
      const dx = to.x - pos.x;
      const dz = to.z - pos.z;
      const far = hypot(dx, dz);
      if (far <= speed * dt * 1.2) {
        pos.set(to.x, 0, to.z);
        p.path.shift();
        if (!p.path.length) this.arrived(p, time);
      } else {
        pos.x += (dx / far) * speed * dt;
        pos.z += (dz / far) * speed * dt;
      }
      this.turn(p, atan2(dx, dz), dt, 12);
      p.body.update(dt, time, p.running ? "run" : "walk");
      return;
    }
    let action: Action = "stand";
    let face = 0;
    if (p.place === "table" && table) {
      face = tablePlace(p.room.table, table.index, table.count).face;
      action = mood === "talk" ? "talk" : mood === "work" ? "type" : mood === "think" ? "think" : "listen";
    } else if (p.place === "desk") {
      action = mood === "work" ? "type" : mood === "talk" ? "talk" : "think";
    } else if (p.place === "front") action = "raise";
    else if (p.place === "nap") action = "sleep";
    else if (mood === "done") action = "cheer";
    else if (mood === "oops") action = "sad";
    else {
      if (dt && time > p.until) this.amuse(p, time);
      if (p.path.length) action = "walk";
      else if (p.pastime !== "wander" && p.pastime !== "kick") action = p.pastime;
    }
    const screen = this.screens.get(p.resident.id);
    if (screen) {
      const on = p.place === "desk" ? 1.1 + 0.25 * Math.sin(time * 9) * (mood === "work" ? 1 : 0) : 0.05;
      screen.emissiveIntensity += (on - screen.emissiveIntensity) * (dt ? min(1, dt * 6) : 1);
    }
    this.turn(p, face, dt, 8);
    p.body.update(dt, time, action);
  }

  private spot(p: Person): Point {
    if (p.place === "table" && p.resident.table)
      return tablePlace(p.room.table, p.resident.table.index, p.resident.table.count);
    if (p.place === "front") return { x: playground(p.room).right - 0.3, z: p.room.play.front - 0.15 };
    if (p.place === "nap") return { x: p.desk.x, z: p.desk.z + 0.62 };
    return seatAt(p.desk);
  }

  /** Nothing to do: find something fun. */
  private amuse(p: Person, time: number) {
    const ground = playground(p.room);
    const ball = this.balls.find((b) => b.room === p.room);
    p.pastime = PASTIMES[Math.floor(random() * PASTIMES.length)];
    p.until = time + between(2.5, 6);
    const pos = p.body.root.position;
    if (p.pastime === "kick" && ball) {
      p.running = true;
      p.until = time + 6;
      const at = ball.mesh.position;
      p.path = [...route(p.room, pos, { x: at.x, z: at.z })];
    } else if (p.pastime === "wander" || pos.z < ground.back - 0.05) {
      p.running = random() < 0.3;
      p.path = route(p.room, pos, { x: between(ground.left, ground.right), z: between(ground.back, ground.front) });
    }
  }

  private arrived(p: Person, time: number) {
    if (p.place !== "free" || p.pastime !== "kick") return;
    const ball = this.balls.find((b) => b.room === p.room);
    const pos = p.body.root.position;
    if (!ball || hypot(ball.mesh.position.x - pos.x, ball.mesh.position.z - pos.z) > 0.6) {
      p.until = 0;
      return;
    }
    // Pass to somebody else who is free, or just have a good kick.
    const mates = [...this.people.values()].filter((o) => o !== p && o.room === p.room && o.place === "free");
    const mate = mates[Math.floor(random() * mates.length)]?.body.root.position;
    const ground = playground(p.room);
    const to = mate ?? { x: between(ground.left, ground.right), z: between(ground.back, ground.front) };
    const angle = atan2(to.x - pos.x, to.z - pos.z);
    const power = between(2.2, 3.4);
    ball.vx = Math.sin(angle) * power;
    ball.vz = Math.cos(angle) * power;
    ball.vy = between(1.4, 2.6);
    p.pastime = "hop";
    p.until = time + 1.2;
  }

  private roll(ball: Ball, dt: number) {
    if (!dt) return;
    const { position: at, rotation } = ball.mesh;
    const ground = playground(ball.room);
    at.x += ball.vx * dt;
    at.z += ball.vz * dt;
    at.y += ball.vy * dt;
    ball.vy -= 9 * dt;
    if (at.y < BALL) {
      at.y = BALL;
      ball.vy = ball.vy < -0.6 ? ball.vy * -0.55 : 0;
    }
    const drag = Math.exp(-dt * 1.1);
    ball.vx *= drag;
    ball.vz *= drag;
    if (at.x < ground.left || at.x > ground.right) ball.vx = Math.abs(ball.vx) * (at.x < ground.left ? 1 : -1);
    if (at.z < ground.back || at.z > ground.front) ball.vz = Math.abs(ball.vz) * (at.z < ground.back ? 1 : -1);
    rotation.x += (ball.vz * dt) / BALL;
    rotation.z -= (ball.vx * dt) / BALL;
  }

  /** People at leisure step out of each other's way. */
  private keepApart() {
    const loose = [...this.people.values()].filter((p) => p.place === "free");
    for (let i = 0; i < loose.length; i++)
      for (let j = i + 1; j < loose.length; j++) {
        if (loose[i].room !== loose[j].room) continue;
        const a = loose[i].body.root.position;
        const b = loose[j].body.root.position;
        const dx = b.x - a.x || 0.01;
        const dz = b.z - a.z;
        const far = hypot(dx, dz);
        if (far >= 0.72) continue;
        const push = (0.72 - far) * 0.06;
        a.x -= (dx / far) * push;
        a.z -= (dz / far) * push;
        b.x += (dx / far) * push;
        b.z += (dz / far) * push;
      }
  }

  private follow(dt: number, time: number) {
    const you = this.you!;
    const host = you.beside ? this.people.get(you.beside) : undefined;
    const room = host?.room ?? this.plans[0];
    const pos = you.body.root.position;
    const near = host?.body.root.position;
    // Stand in front of a desk, or beside someone on the open floor.
    const target = near
      ? host?.place === "table"
        ? { x: room.table.x - 1.5, z: room.table.z + 0.95 }
        : near.z < room.play.back - 0.1
          ? { x: near.x + 0.35, z: near.z + 1.35 }
          : { x: near.x - 0.85, z: near.z + 0.15 }
      : this.doorway(room);
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const far = hypot(dx, dz);
    if (!dt) pos.set(target.x, 0, target.z);
    const moving = dt > 0 && far > 0.25;
    if (moving) {
      const speed = min(far * 3, far > 2.5 ? RUN * 1.8 : WALK * 1.6);
      pos.x += (dx / far) * speed * dt;
      pos.z += (dz / far) * speed * dt;
    }
    const face = moving ? atan2(dx, dz) : near ? atan2(near.x - pos.x, near.z - pos.z) : 0.5;
    you.face = ease(you.face, face, dt, 10);
    you.body.root.rotation.y = you.face;
    you.body.update(dt, time, moving ? (far > 2.5 ? "run" : "walk") : near ? "listen" : "stand");
  }

  private turn(p: Person, face: number, dt: number, rate: number) {
    p.face = ease(p.face, face, dt, rate);
    p.body.root.rotation.y = p.face;
  }

  private furnish(room: OfficeRoom, plan: RoomPlan) {
    const tint = new THREE.Color(room.color);
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    const back = plan.z - plan.d / 2;
    const left = plan.x - plan.w / 2;
    const wall = new THREE.Color(0xf3ebe0).lerp(tint, 0.16);
    add(new RoundedBoxGeometry(plan.w, 0.2, plan.d, 3, 0.08), matte(0xe3c9a6), plan.x, -0.1, plan.z);
    add(new RoundedBoxGeometry(plan.w, WALL, 0.12, 3, 0.05), matte(wall), plan.x, WALL / 2, back + 0.06);
    add(new RoundedBoxGeometry(0.12, WALL, plan.d, 3, 0.05), matte(wall), left + 0.06, WALL / 2, plan.z);
    add(new THREE.BoxGeometry(plan.w - 0.1, 0.05, 0.14), matte(tint), plan.x, WALL - 0.02, back + 0.06);
    // A window with the sky outside at this hour.
    const hour = new Date().getHours();
    const sky = hour >= 7 && hour < 17 ? 0x9fd6f5 : hour >= 5 && hour < 20 ? 0xf5b08a : 0x39406e;
    const pane = matte(sky, 0.3);
    pane.emissive.set(sky);
    pane.emissiveIntensity = 0.35;
    for (const x of plan.w > 6.5 ? [-plan.w / 4, plan.w / 4] : [plan.w / 5]) {
      add(new RoundedBoxGeometry(1.35, 0.72, 0.06, 3, 0.03), matte(0xffffff), plan.x + x, 0.76, back + 0.13);
      add(new THREE.BoxGeometry(1.2, 0.57, 0.04), pane, plan.x + x, 0.76, back + 0.155);
      add(new THREE.BoxGeometry(0.045, 0.59, 0.05), matte(0xffffff), plan.x + x, 0.76, back + 0.165);
    }
    const wood = matte(0xc89a6b, 0.7);
    const pale = matte(0xf7f1e8, 0.7);
    room.people.forEach((person, i) => {
      const { x, z } = plan.desks[i];
      add(new RoundedBoxGeometry(1.15, 0.07, 0.56, 3, 0.03), wood, x, 0.46, z);
      for (const side of [-0.48, 0.48]) add(new THREE.BoxGeometry(0.06, 0.45, 0.46), pale, x + side, 0.22, z);
      const screen = matte(0x2c3040, 0.4);
      screen.emissive.set(0x9fc4ff);
      screen.emissiveIntensity = 0.05;
      this.screens.set(person.id, screen);
      add(new RoundedBoxGeometry(0.4, 0.02, 0.27, 2, 0.01), matte(0xd5d9e2, 0.4), x, 0.505, z - 0.05);
      const lid = add(new RoundedBoxGeometry(0.4, 0.25, 0.018, 2, 0.008), matte(0xd5d9e2, 0.4), x, 0.6, z + 0.115);
      lid.rotation.x = 0.28;
      const glow = add(new THREE.BoxGeometry(0.36, 0.21, 0.006), screen, x, 0.605, z + 0.102);
      glow.rotation.x = 0.28;
      add(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 16), matte(tint, 0.5), x + 0.38, 0.54, z + 0.06);
    });
    const rug = add(
      new THREE.CylinderGeometry(1.42, 1.42, 0.02, 48),
      matte(tint.clone().lerp(new THREE.Color(0xffffff), 0.45), 1),
      plan.table.x,
      0.011,
      plan.table.z,
    );
    rug.castShadow = false;
    add(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 40), wood, plan.table.x, 0.43, plan.table.z);
    add(new THREE.CylinderGeometry(0.08, 0.2, 0.42, 20), pale, plan.table.x, 0.21, plan.table.z);
    this.plant(left + 0.5, back + 0.5);
    if (room.people.length) {
      const ground = playground(plan);
      const mesh = add(
        new THREE.SphereGeometry(BALL, 24, 18),
        stripes(tint),
        (ground.left + ground.right) / 2,
        BALL,
        (ground.back + ground.front) / 2,
      );
      this.balls.push({ mesh, room: plan, vx: 0, vz: 0, vy: 0 });
    }
  }

  private plant(x: number, z: number) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.26, 24), matte(0xd98a63));
    pot.position.set(x, 0.13, z);
    pot.castShadow = true;
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 14, 10).scale(0.55, 1.9, 0.3),
        matte(i % 2 ? 0x5da35a : 0x74b868),
      );
      const angle = (i / 7) * PI * 2;
      leaf.position.set(Math.sin(angle) * 0.11, 0.36 + (i % 3) * 0.05, Math.cos(angle) * 0.11);
      leaf.rotation.set(Math.cos(angle) * 0.5, angle, -Math.sin(angle) * 0.5);
      leaf.castShadow = true;
      pot.add(leaf);
    }
    this.scene.add(pot);
  }
}

const BALL = 0.15;

/** A beach ball, coloured by its corners. */
function stripes(tint: THREE.Color) {
  const material = matte(0xffffff, 0.45);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.stripe = { value: tint };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt;\nuniform vec3 stripe;")
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\nif (sin(atan(vAt.z, vAt.x) * 4.0) > 0.0) diffuseColor.rgb = stripe;",
      );
  };
  return material;
}

/** Ease one angle toward another the short way round. */
function ease(from: number, to: number, dt: number, rate: number): number {
  if (!dt) return to;
  const gap = atan2(Math.sin(to - from), Math.cos(to - from));
  return from + gap * (1 - Math.exp(-dt * rate));
}
