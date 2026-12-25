import * as THREE from "three";
import type { Look } from "@/lib/ui/botLook";
import { furry } from "./fur";

/** What a body is doing. Every pose is worked out from this and the time. */
export type Action =
  | "stand"
  | "walk"
  | "run"
  | "type"
  | "think"
  | "talk"
  | "listen"
  | "wave"
  | "raise"
  | "cheer"
  | "hop"
  | "dance"
  | "stretch"
  | "sit"
  | "sleep"
  | "sad"
  | "plug";

const HIP = 0.2;
const SHOULDER = 0.52;

/** Joint angles and offsets a pose sets. Arms: `fwd` swings forward, `out` away from the body. */
const REST = {
  lift: 0,
  lean: 0,
  tilt: 0,
  turn: 0,
  squash: 0,
  headNod: 0,
  headTurn: 0,
  headTilt: 0,
  armLFwd: 0,
  armLOut: 0.35,
  armRFwd: 0,
  armROut: 0.35,
  legL: 0,
  legR: 0,
  mouth: 0,
  lids: 0,
  smile: 1,
};
type Pose = typeof REST;

const { sin, cos, abs, max, PI } = Math;

/** The pose for an action at time `t`. `beat` desynchronises characters from each other. */
export function poseFor(action: Action, t: number, beat = 0): Pose {
  const p = { ...REST };
  const s = t + beat * 7;
  p.squash = 0.012 * sin(s * 2.2);
  p.headTilt = 0.05 * sin(s * 0.9);
  p.headTurn = 0.22 * sin(s * 0.53) * max(0, sin(s * 0.31));
  switch (action) {
    case "walk":
    case "run": {
      const run = action === "run";
      const step = s * (run ? 15 : 9.5);
      const swing = run ? 1.15 : 0.65;
      p.legL = swing * sin(step);
      p.legR = -p.legL;
      p.armLFwd = swing * -sin(step) + (run ? 0.5 : 0);
      p.armRFwd = swing * sin(step) + (run ? 0.5 : 0);
      p.lift = (run ? 0.09 : 0.035) * abs(cos(step));
      p.lean = run ? 0.24 : 0.07;
      p.tilt = 0.06 * sin(step);
      p.headTurn = 0;
      if (run) p.mouth = 0.45;
      break;
    }
    case "type":
      p.lean = 0.1;
      p.headNod = 0.16 + 0.05 * sin(s * 1.7);
      p.headTurn = 0.16 * sin(s * 1.1);
      p.armLFwd = 1.15 + 0.16 * sin(s * 19);
      p.armRFwd = 1.15 + 0.16 * sin(s * 17 + 1.6);
      p.armLOut = p.armROut = -0.12;
      p.lift = 0.006 * sin(s * 17);
      break;
    case "think":
      p.headTilt = 0.2 + 0.06 * sin(s * 1.4);
      p.headNod = -0.16;
      p.headTurn = 0.3 * sin(s * 0.8);
      p.armRFwd = 2.15;
      p.armROut = -0.42;
      p.armLFwd = 0.75;
      p.armLOut = -0.5;
      p.tilt = 0.05 * sin(s * 1.4);
      p.smile = 0.4;
      break;
    case "talk":
      p.mouth = 0.25 + 0.75 * abs(sin(s * 9) * sin(s * 3.7));
      p.armRFwd = 1.0 + 0.45 * sin(s * 3.6);
      p.armROut = 0.45 + 0.25 * sin(s * 2.9);
      p.armLFwd = 0.6 + 0.4 * sin(s * 2.7 + 2);
      p.armLOut = 0.45;
      p.headNod = 0.09 * sin(s * 5);
      p.headTilt = 0.1 * sin(s * 2.1);
      p.lift = 0.015 * abs(sin(s * 4));
      break;
    case "listen":
      p.headNod = 0.12 * max(0, sin(s * 3));
      p.headTilt = 0.14;
      p.lean = 0.08;
      break;
    case "wave":
      p.armROut = 2.55 + 0.4 * sin(s * 10);
      p.headTilt = 0.16;
      p.mouth = 0.4;
      p.lift = 0.02 * abs(sin(s * 5));
      break;
    case "raise":
      p.armROut = 2.9 + 0.16 * sin(s * 11);
      p.lift = 0.14 * max(0, sin(s * 6.5));
      p.mouth = 0.5;
      p.headNod = -0.12;
      break;
    case "cheer": {
      const up = max(0, sin(s * 6.5));
      p.lift = 0.3 * up;
      p.squash = up ? 0.05 : -0.09;
      p.armLOut = p.armROut = 2.6 + 0.3 * sin(s * 14);
      p.legL = 0.35 * up;
      p.legR = -0.35 * up;
      p.mouth = 0.9;
      break;
    }
    case "hop": {
      const up = max(0, sin(s * 5.2));
      p.lift = 0.22 * up;
      p.squash = up ? 0.05 : -0.08;
      p.armLOut = p.armROut = 0.5 + 0.9 * up;
      break;
    }
    case "dance":
      p.tilt = 0.2 * sin(s * 5);
      p.turn = 0.45 * sin(s * 2.5);
      p.lift = 0.05 * abs(sin(s * 5));
      p.armLOut = 1.5 + 1.0 * sin(s * 5);
      p.armROut = 1.5 - 1.0 * sin(s * 5);
      p.headTilt = -0.2 * sin(s * 5);
      p.legL = 0.35 * max(0, sin(s * 5));
      p.legR = 0.35 * max(0, -sin(s * 5));
      p.mouth = 0.5;
      break;
    case "stretch":
      p.armLOut = p.armROut = 2.75;
      p.squash = 0.07 + 0.02 * sin(s * 2);
      p.headNod = -0.25;
      p.tilt = 0.14 * sin(s * 1.3);
      p.lids = 1;
      p.mouth = 0.7;
      break;
    case "sit":
      p.lift = -0.15;
      p.legL = p.legR = 1.45;
      p.legL += 0.14 * sin(s * 3);
      p.legR -= 0.14 * sin(s * 3);
      p.armLOut = p.armROut = 0.6;
      p.armLFwd = p.armRFwd = -0.35;
      break;
    case "sleep":
      p.lift = -0.15;
      p.legL = p.legR = 1.45;
      p.lean = 0.12;
      p.headNod = 0.42 + 0.05 * sin(s * 1.1);
      p.headTilt = 0.22;
      p.headTurn = 0;
      p.squash = 0.03 * sin(s * 1.1);
      p.lids = 1;
      p.mouth = 0.18 + 0.12 * sin(s * 1.1);
      p.smile = 0.3;
      break;
    case "sad":
      p.headNod = 0.38;
      p.headTurn = 0.14 * sin(s * 2.4);
      p.lean = 0.1;
      p.armLOut = p.armROut = 0.08;
      p.smile = -0.8;
      break;
    case "plug":
      p.armLFwd = p.armRFwd = 1.5 + 0.06 * sin(s * 2);
      p.armLOut = p.armROut = 0.25 + 0.09 * sin(s * 2.4);
      p.headNod = 0.1;
      break;
  }
  return p;
}

const smooth = (color: THREE.ColorRepresentation, roughness = 0.7) =>
  new THREE.MeshStandardMaterial({ color, roughness });
const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  return m;
};

const FACE = 0xffe9d2;
const DARK = 0x231a1c;

/** One little furry person, built from simple shapes and moved by `poseFor`. */
export class Character {
  readonly root = new THREE.Group();
  /** The ends of the arms, for things to hold. */
  readonly hands: [THREE.Object3D, THREE.Object3D];
  /** Where they are looking, -1 to 1 each way. */
  readonly gaze = { x: 0, y: 0 };
  private readonly hips = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly arms: [THREE.Group, THREE.Group];
  private readonly legs: [THREE.Group, THREE.Group];
  private readonly eyes: THREE.Mesh[] = [];
  private readonly smile: THREE.Mesh;
  private readonly mouth: THREE.Mesh;
  private readonly now: Pose = { ...REST };
  private readonly beat = Math.random();
  private blinkAt = Math.random() * 4;

  constructor(look: Look, layers = 12) {
    const color = new THREE.Color(look.color);
    const darker = color.clone().offsetHSL(0, 0.03, -0.12);
    this.root.add(this.hips);
    this.hips.position.y = HIP;

    const trunk = furry(new THREE.SphereGeometry(0.25, 28, 20).scale(1, 1.12, 0.92), color, layers);
    trunk.position.y = 0.2;
    this.hips.add(trunk);

    this.head.position.y = 0.42;
    this.hips.add(this.head);
    const skull = furry(new THREE.SphereGeometry(0.31, 36, 26).scale(1.05, 0.98, 0.95), color, layers);
    skull.position.y = 0.2;
    this.head.add(skull);

    const face = mesh(new THREE.SphereGeometry(0.262, 32, 24).scale(1, 0.84, 0.5), smooth(FACE, 0.65), 0, 0.185, 0.2);
    this.head.add(face);
    for (const side of [-1, 1]) {
      const eye = mesh(
        new THREE.SphereGeometry(0.035, 16, 12).scale(1, 1.18, 0.6),
        smooth(DARK, 0.18),
        side * 0.105,
        0.215,
        0.318,
      );
      eye.add(
        mesh(
          new THREE.SphereGeometry(0.011, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
          0.011,
          0.017,
          0.018,
        ),
      );
      this.eyes.push(eye);
      const cheek = mesh(
        new THREE.CircleGeometry(0.037, 20),
        new THREE.MeshBasicMaterial({ color: 0xff9d8c, transparent: true, opacity: 0.5, depthWrite: false }),
        side * 0.165,
        0.142,
        0.309,
      );
      cheek.rotation.set(0.16, side * 0.44, 0);
      this.head.add(eye, cheek);
    }
    this.smile = mesh(new THREE.TorusGeometry(0.042, 0.0085, 8, 16, PI * 0.8), smooth(DARK, 0.5), 0, 0.165, 0.325);
    this.smile.rotation.z = PI * 1.1;
    this.mouth = mesh(new THREE.SphereGeometry(0.04, 16, 12).scale(1, 1, 0.35), smooth(0x7c2b32, 0.6), 0, 0.128, 0.322);
    this.head.add(this.smile, this.mouth);

    const limb = (x: number, y: number, length: number, radius: number, parent: THREE.Object3D) => {
      const joint = new THREE.Group();
      joint.position.set(x, y, 0);
      const part = furry(new THREE.CapsuleGeometry(radius, length, 6, 14), color, max(4, layers >> 1), 0.02);
      part.position.y = -length / 2;
      joint.add(part);
      parent.add(joint);
      return joint;
    };
    this.arms = [limb(-0.2, SHOULDER - HIP, 0.17, 0.062, this.hips), limb(0.2, SHOULDER - HIP, 0.17, 0.062, this.hips)];
    this.legs = [limb(-0.115, 0.03, 0.1, 0.075, this.hips), limb(0.115, 0.03, 0.1, 0.075, this.hips)];
    this.hands = [new THREE.Group(), new THREE.Group()];
    this.hands.forEach((hand, i) => {
      hand.position.y = -0.21;
      this.arms[i].add(hand);
    });
    for (const leg of this.legs) {
      const foot = mesh(
        new THREE.SphereGeometry(0.085, 16, 12).scale(1, 0.62, 1.35),
        smooth(darker, 0.9),
        0,
        -0.165,
        0.035,
      );
      foot.castShadow = true;
      leg.add(foot);
    }
    if (look.hat !== undefined) {
      const hat = HATS[look.hat % HATS.length](color, darker);
      hat.traverse((o) => (o.castShadow = true));
      this.head.add(hat);
    }
  }

  /** Ease toward an action's pose, so one flows into the next. `dt` 0 snaps to a still pose. */
  update(dt: number, time: number, action: Action) {
    const target = poseFor(action, dt ? time : 0.4, dt ? this.beat : 0);
    const fast = action === "run" || action === "type" || action === "walk";
    const k = dt ? 1 - Math.exp(-dt * (fast ? 22 : 11)) : 1;
    const p = this.now;
    for (const key in p) p[key as keyof Pose] += (target[key as keyof Pose] - p[key as keyof Pose]) * k;

    if (time > this.blinkAt + 0.14) this.blinkAt = time + 1.6 + Math.random() * 4;
    const shut = max(p.lids, dt && time > this.blinkAt ? 1 : 0);
    for (const eye of this.eyes) eye.scale.y = max(0.12, 1 - shut);

    this.hips.position.y = HIP + p.lift;
    this.hips.rotation.set(p.lean, p.turn, p.tilt);
    this.hips.scale.set(1 - p.squash / 2, 1 + p.squash, 1 - p.squash / 2);
    const awake = 1 - p.lids;
    this.head.rotation.set(p.headNod + this.gaze.y * 0.35 * awake, p.headTurn + this.gaze.x * 0.6 * awake, p.headTilt);
    this.arms[0].rotation.set(-p.armLFwd, 0, -p.armLOut);
    this.arms[1].rotation.set(-p.armRFwd, 0, p.armROut);
    this.legs[0].rotation.x = -p.legL;
    this.legs[1].rotation.x = -p.legR;
    this.mouth.scale.setScalar(max(0.001, p.mouth));
    this.smile.visible = p.mouth < 0.2;
    this.smile.scale.y = p.smile;
  }
}

/** A hat sits on a head whose top is at y ≈ 0.5. Each tells you the job at a glance. */
type Hat = (color: THREE.Color, darker: THREE.Color) => THREE.Object3D;
const group = (...parts: THREE.Object3D[]) => new THREE.Group().add(...parts);
const ball = (r: number, c: THREE.ColorRepresentation, x: number, y: number, z = 0, roughness = 0.4) =>
  mesh(new THREE.SphereGeometry(r, 18, 14), smooth(c, roughness), x, y, z);
const box = (w: number, h: number, d: number, c: THREE.ColorRepresentation, x: number, y: number, z = 0) =>
  mesh(new THREE.BoxGeometry(w, h, d), smooth(c), x, y, z);
const rod = (r: number, h: number, c: THREE.ColorRepresentation, x: number, y: number, z = 0, tilt = 0) => {
  const m = mesh(new THREE.CylinderGeometry(r, r, h, 14), smooth(c, 0.5), x, y, z);
  m.rotation.z = tilt;
  return m;
};
const glow = (r: number, c: THREE.ColorRepresentation, x: number, y: number) => {
  const m = ball(r, c, x, y);
  (m.material as THREE.MeshStandardMaterial).emissive.set(c);
  (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.55;
  return m;
};
const flat = (shape: THREE.Shape, depth: number, c: THREE.ColorRepresentation, y: number, z = 0) =>
  mesh(
    new THREE.ExtrudeGeometry(shape, { depth, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }),
    smooth(c, 0.5),
    0,
    y,
    z - depth / 2,
  );
const star = (points: number, outer: number, inner: number) => {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / (points * 2)) * PI * 2 + PI / 2;
    shape[i ? "lineTo" : "moveTo"](r * cos(a), r * sin(a));
  }
  shape.closePath();
  return shape;
};
const band = (c: THREE.ColorRepresentation) => {
  const m = mesh(new THREE.TorusGeometry(0.335, 0.022, 10, 40, PI), smooth(c, 0.5), 0, 0.2, 0);
  return m;
};

const HATS: Hat[] = [
  // Star
  () => group(rod(0.012, 0.1, 0x8b5a3c, 0, 0.54), flat(star(5, 0.095, 0.045), 0.03, 0xffc83d, 0.66)),
  // Aviator goggles
  () => {
    const g = group(band(0x4a3527));
    for (const x of [-0.095, 0.095]) {
      const rim = mesh(new THREE.TorusGeometry(0.07, 0.02, 12, 26), smooth(0x9a7c55, 0.35), x, 0.415, 0.215);
      const lens = mesh(
        new THREE.SphereGeometry(0.066, 18, 12).scale(1, 1, 0.35),
        smooth(0x9adcf0, 0.1),
        x,
        0.415,
        0.215,
      );
      rim.rotation.x = lens.rotation.x = -0.75;
      g.add(rim, lens);
    }
    return g;
  },
  // Sprout
  () => {
    const g = group(rod(0.013, 0.11, 0x5d8c3a, 0, 0.55));
    for (const side of [-1, 1]) {
      const leaf = mesh(
        new THREE.SphereGeometry(0.085, 18, 12).scale(1.2, 0.26, 0.62),
        smooth(0x7cc04b, 0.6),
        side * 0.09,
        0.63,
        0,
      );
      leaf.rotation.z = side * 0.42;
      g.add(leaf);
    }
    return g;
  },
  // Pencil tucked by the ear
  () => {
    const tip = mesh(new THREE.ConeGeometry(0.026, 0.06, 10), smooth(0xf2d3a4), 0, 0.15, 0);
    const pencil = group(rod(0.026, 0.24, 0xf5b82e, 0, 0), rod(0.027, 0.04, 0xe8788a, 0, -0.13), tip);
    pencil.position.set(0.31, 0.36, 0.06);
    pencil.rotation.set(0.5, 0, 0.35);
    return pencil;
  },
  // Round glasses
  () => {
    const g = group(rod(0.008, 0.05, 0x5a3b2a, 0, 0.215, 0.35, PI / 2));
    for (const x of [-0.105, 0.105])
      g.add(mesh(new THREE.TorusGeometry(0.073, 0.0105, 10, 28), smooth(0x5a3b2a, 0.35), x, 0.215, 0.335));
    return g;
  },
  // Twin antennas
  () =>
    group(
      rod(0.011, 0.17, 0xb8bfcc, -0.12, 0.56, 0, 0.35),
      rod(0.011, 0.17, 0xb8bfcc, 0.12, 0.56, 0, -0.35),
      ball(0.04, 0xe9edf5, -0.15, 0.65, 0, 0.15),
      ball(0.04, 0xe9edf5, 0.15, 0.65, 0, 0.15),
    ),
  // Headset
  () => {
    const g = group(
      band(0x3b3f4d),
      rod(0.009, 0.17, 0x3b3f4d, 0.27, 0.1, 0.18, 0.9),
      ball(0.024, 0x23262f, 0.2, 0.06, 0.27),
    );
    for (const x of [-0.335, 0.335]) g.add(rod(0.075, 0.06, 0x3b3f4d, x, 0.2, 0, PI / 2));
    return g;
  },
  // Bar chart crown
  () =>
    group(
      box(0.055, 0.08, 0.055, 0x4fc3b0, -0.08, 0.53),
      box(0.055, 0.14, 0.055, 0xffc05c, 0, 0.56),
      box(0.055, 0.2, 0.055, 0xff8a70, 0.08, 0.58),
    ),
  // Explorer hat
  () =>
    group(
      mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.025, 36), smooth(0xc99a5b, 0.9), 0, 0.4, -0.02),
      mesh(
        new THREE.SphereGeometry(0.255, 28, 14, 0, PI * 2, 0, PI / 2).scale(1, 0.75, 1),
        smooth(0xd6aa6c, 0.9),
        0,
        0.4,
        -0.02,
      ),
      mesh(new THREE.CylinderGeometry(0.258, 0.262, 0.045, 32), smooth(0x7a4a2c), 0, 0.43, -0.02),
    ),
  // Graduation cap
  () => {
    const board = box(0.46, 0.025, 0.46, 0x2f4a92, 0, 0.55);
    board.rotation.y = PI / 4;
    return group(
      rod(0.2, 0.1, 0x2f4a92, 0, 0.49),
      board,
      rod(0.007, 0.15, 0xffc83d, 0.27, 0.48),
      ball(0.024, 0xffc83d, 0.27, 0.4),
    );
  },
  // Light bulb
  () => group(rod(0.034, 0.06, 0x9097a5, 0, 0.53), glow(0.085, 0xffd84f, 0, 0.64)),
  // Gear
  () => {
    const gear = flat(star(8, 0.115, 0.078), 0.04, 0x8f94ad, 0.6);
    gear.add(mesh(new THREE.TorusGeometry(0.04, 0.014, 8, 20), smooth(0x5f647d), 0, 0, 0.045));
    return gear;
  },
  // Connected nodes
  () =>
    group(
      rod(0.01, 0.13, 0x7a5a48, 0, 0.55),
      rod(0.01, 0.15, 0x7a5a48, -0.07, 0.53, 0, 1),
      rod(0.01, 0.15, 0x7a5a48, 0.07, 0.53, 0, -1),
      ball(0.048, 0xff9a3d, 0, 0.64),
      ball(0.042, 0x5aa9f0, -0.15, 0.575),
      ball(0.042, 0xa87be0, 0.15, 0.575),
    ),
  // Paper hat
  () => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.23, 0);
    shape.lineTo(0, 0.22);
    shape.lineTo(0.23, 0);
    shape.closePath();
    const fold = flat(shape, 0.1, 0xf5f1e6, 0.46);
    fold.add(box(0.44, 0.055, 0.13, 0xe5dfcf, 0, 0.02, 0.05));
    return fold;
  },
  // Cat ears
  (color) => {
    const g = new THREE.Group();
    for (const side of [-1, 1]) {
      const ear = mesh(
        new THREE.ConeGeometry(0.095, 0.17, 20).scale(1, 1, 0.6),
        smooth(color, 1),
        side * 0.19,
        0.49,
        0,
      );
      ear.rotation.z = side * -0.35;
      ear.add(mesh(new THREE.ConeGeometry(0.055, 0.11, 16).scale(1, 1, 0.5), smooth(0xffb3b3, 0.9), 0, -0.015, 0.035));
      g.add(ear);
    }
    return g;
  },
  // Single glowing antenna
  () => group(rod(0.012, 0.13, 0x5d6b62, 0, 0.555), glow(0.05, 0x5fe0a0, 0, 0.65)),
];
