/** One set of actions for everybody. An action is numbers for the shared body, so a new one works for every animal. */

export const ACTIONS = [
  "stand",
  "walk",
  "sit",
  "type",
  "laptop",
  "think",
  "talk",
  "listen",
  "wave",
  "raise",
  "cheer",
  "sad",
  "sleep",
  "drink",
  "water",
  "connect",
] as const;
export type Action = (typeof ACTIONS)[number];

export type Prop = "mug" | "can" | "laptop";

export interface Pose {
  /** Off the ground, in figure units. */
  lift: number;
  /** Taller and thinner above zero. */
  stretch: number;
  /** Whole body to one side, in radians. */
  tilt: number;
  /** Head down, round and to one side, in radians. */
  nod: number;
  turn: number;
  lean: number;
  /** Each arm: how far forward, then how far out from the body. */
  left: [number, number];
  right: [number, number];
  /** Each leg: how far forward. */
  legs: [number, number];
  eyes: "open" | "shut" | "happy" | "sad";
  mouth: "smile" | "open" | "frown";
  hold?: Prop;
  /** Both hands are needed, so whatever they carry is put away. */
  busy?: boolean;
}

/** Everything repeats after this many seconds, so a drawn frame can be used again. */
export const LOOP = 4;
const { PI, abs, max, sin } = Math;

export function poseFor(action: Action, time: number): Pose {
  const at = ((time % LOOP) + LOOP) % LOOP;
  /** A wave going up and down `n` times a loop. */
  const beat = (n: number, shift = 0) => sin((at / LOOP) * PI * 2 * n + shift);
  const pose: Pose = {
    lift: 0,
    stretch: 0.012 * beat(2),
    tilt: 0,
    nod: 0,
    turn: 0,
    lean: 0.05 * beat(1),
    left: [0, 0.42],
    right: [0, 0.42],
    legs: [0, 0],
    eyes: at < 0.14 ? "shut" : "open",
    mouth: "smile",
  };
  switch (action) {
    case "walk": {
      const step = beat(6);
      return {
        ...pose,
        stretch: 0,
        lift: 0.09 * abs(beat(6, PI / 2)),
        tilt: 0.05 * step,
        lean: 0,
        legs: [0.75 * step, -0.75 * step],
        left: [-0.6 * step, 0.35],
        right: [0.6 * step, 0.35],
      };
    }
    case "sit":
      return { ...pose, legs: [1.1 + 0.12 * beat(2), 1.1 - 0.12 * beat(2)], left: [0.5, 0.2], right: [0.5, 0.2] };
    case "type":
    case "laptop":
      return {
        ...pose,
        busy: true,
        nod: 0.1,
        left: [1.15 + 0.16 * beat(16), 0.05],
        right: [1.15 - 0.16 * beat(16), 0.05],
        hold: action === "laptop" ? "laptop" : undefined,
      };
    case "think":
      return { ...pose, nod: -0.06, turn: 0.12, lean: 0.14 + 0.04 * beat(1), right: [1.95, -0.5], left: [0.5, 0.1] };
    case "talk":
      return {
        ...pose,
        mouth: beat(10) + beat(6) > 0.1 ? "open" : "smile",
        nod: 0.05 * beat(4),
        left: [0.7 + 0.25 * beat(4), 0.55],
        right: [0.9 + 0.3 * beat(3), 0.7],
      };
    case "listen":
      return { ...pose, lean: 0.12, nod: 0.08 * max(0, beat(3)) };
    case "wave":
      return { ...pose, mouth: "open", lean: 0.09, right: [0.3, 2 + 0.22 * beat(8)] };
    case "raise":
      return { ...pose, lift: 0.16 * max(0, beat(4)), mouth: "open", right: [0.25, 2.3 + 0.08 * beat(8)] };
    case "cheer": {
      const up = abs(beat(4));
      return {
        ...pose,
        lift: 0.55 * up,
        stretch: up > 0.25 ? 0.04 : -0.07,
        lean: 0.08 * beat(4),
        eyes: "happy",
        mouth: "open",
        left: [0.3, 2.1 + 0.2 * beat(8)],
        right: [0.3, 2.1 - 0.2 * beat(8)],
      };
    }
    case "sad":
      return {
        ...pose,
        nod: 0.24,
        turn: 0.06 * beat(2),
        eyes: "sad",
        mouth: "frown",
        left: [0, 0.15],
        right: [0, 0.15],
      };
    case "sleep":
      return {
        ...pose,
        stretch: 0.03 * beat(1),
        nod: 0.26,
        lean: 0.16,
        eyes: "shut",
        left: [0.4, 0.1],
        right: [0.4, 0.1],
      };
    case "drink": {
      const sip = max(0, beat(1)) > 0.6;
      return { ...pose, hold: "mug", right: [sip ? 1.9 : 1.15, -0.25], eyes: sip ? "shut" : pose.eyes };
    }
    case "water":
      return { ...pose, hold: "can", nod: 0.12, right: [1.25 + 0.06 * beat(2), 0.25] };
    case "connect":
      return { ...pose, busy: true, left: [1.35, 0.1], right: [1.35, 0.1] };
    default:
      return pose;
  }
}
