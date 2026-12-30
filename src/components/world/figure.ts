/** The one body every colleague shares. Animals and clothes decorate it; `Pose` moves it. */
import * as THREE from "three";
import type { Look } from "@/lib/ui/botLook";
import { ANIMALS, HEAD, INK, coatOf, limb } from "./animals";
import { accessorise, dress } from "./clothes";
import type { Pose, Prop } from "./pose";
import { TREATS } from "./treats";
import { Part, egg, onto, pill, ring, rod, spot, tube, type Surface, type Vec } from "./shapes";

const SIDES = [-1, 1] as const;

/** Show one of a set and hide the rest. */
function pick<K extends string>(from: Partial<Record<K, THREE.Object3D>>, chosen: K | undefined) {
  for (const key in from) from[key]!.visible = key === chosen;
}

function buildEyes(look: Look): Record<Pose["eyes"], THREE.Group> {
  const animal = ANIMALS[look.species];
  const { on, x, y } = animal.eyes ?? { on: () => HEAD, x: 0.46, y: 0.02 };
  const shutColor = animal.masked ? "#ffffff" : INK;
  const each = (draw: (part: Part, surface: Surface, cx: number, side: number) => void) => {
    const part = new Part();
    for (const side of SIDES) draw(part, on(side), side * x, side);
    return part.build();
  };
  const open = (sad: boolean) =>
    each((part, s, cx, side) => {
      if (animal.eyes) part.paint(spot(s, cx, y, 0.26, 0.29, 1.012), "#ffffff");
      const [rx, ry] = animal.masked ? [0.17, 0.21] : [0.19, 0.25];
      part.paint(spot(s, cx, y, rx, ry, 1.018), "#1c1220");
      part.paint(spot(s, cx, y - ry * 0.5, rx * 0.64, ry * 0.36, 1.024), animal.iris);
      part.paint(spot(s, cx + 0.06, y + ry * 0.42, 0.075, 0.084, 1.03), "#ffffff");
      part.paint(spot(s, cx - 0.07, y - ry * 0.3, 0.034, 0.038, 1.03), "#ffffff");
      const turn = side * (sad ? -0.45 : -0.12);
      if (!animal.eyes) part.paint(spot(HEAD, cx, y + 0.42, 0.12, 0.03, 1.02, turn), INK);
    });
  const arc = (up: number) =>
    each((part, s, cx) => {
      const points = [-0.17, -0.09, 0, 0.09, 0.17].map((d) =>
        onto(s, cx + d, y + up * (0.09 - (d / 0.17) ** 2 * 0.15), 1.02),
      );
      part.paint(tube(points, 0.032, 14), shutColor);
    });
  return { open: open(false), sad: open(true), shut: arc(-1), happy: arc(1) };
}

function buildMouths(look: Look): Record<Pose["mouth"], THREE.Group> {
  const { beak, mouth = {} } = ANIMALS[look.species];
  const { x = 0, y = -0.34, wide = 1 } = mouth;
  const lip = (part: Part, curve: [number, number][]) =>
    part.paint(
      tube(
        curve.map(([a, b]) => onto(HEAD, x + a * wide, y + b, 1.018)),
        0.022,
        18,
      ),
      INK,
    );
  const smile = (part: Part) =>
    // prettier-ignore
    lip(part, wide > 1 ? [[-0.2, 0.05], [-0.1, -0.05], [0, -0.08], [0.1, -0.05], [0.2, 0.05]] : [[-0.2, 0.02], [-0.1, -0.05], [0, 0.01], [0.1, -0.05], [0.2, 0.02]]);
  const [shut, open, frown] = [new Part(), new Part(), new Part()];
  if (!beak) {
    smile(shut);
    smile(open);
  }
  open.paint(spot(HEAD, x, y - 0.1, 0.11 * wide, 0.095, 1.024), "#b5333f");
  open.paint(spot(HEAD, x, y - 0.145, 0.07 * wide, 0.042, 1.03), "#ff8f92");
  // prettier-ignore
  lip(frown, [[-0.15, -0.1], [-0.08, -0.04], [0, -0.02], [0.08, -0.04], [0.15, -0.1]]);
  return { smile: shut.build(), open: open.build(), frown: frown.build() };
}

function buildProps(): Record<Prop, THREE.Group> {
  const mug = new Part().add(rod(0.21, 0.18, 0.34), "#ff6b6b").add(ring(0.12, 0.04), "#ff6b6b", [0.24, 0, 0]);
  mug.paint(rod(0.17, 0.17, 0.02), "#7a4a34", [0, 0.18, 0]);
  const can = new Part().add(rod(0.2, 0.24, 0.36), "#4f8df5").add(ring(0.16, 0.035), "#86b3ff", [0, 0.24, 0]);
  can.add(
    tube(
      [
        [0, -0.05, 0.2],
        [0, 0.05, 0.45],
        [0, 0.24, 0.62],
      ],
      0.05,
    ),
    "#4f8df5",
  );
  const lid = new THREE.BoxGeometry(1.25, 0.78, 0.05, 2, 2, 1);
  const laptop = new Part().add(lid, "#c9d2e6", [0, 0.36, 0.2], [0.2, 0, 0]);
  laptop.add(new THREE.BoxGeometry(1.25, 0.05, 0.6), "#aab6cf", [0, -0.02, -0.16]);
  laptop.paint(egg(0.09, 0.09, 0.02), "#4f8df5", [0, 0.37, 0.235], [0.2, 0, 0]);
  return {
    mug: mug.build([0, -0.84, 0.12]),
    can: can.build([0, -0.72, 0.26]),
    laptop: laptop.build([0, 0.72, 1.12]),
  };
}

let props: Record<Prop, THREE.Group> | undefined;

export class Figure {
  readonly root = new THREE.Group();
  readonly head: THREE.Group;
  readonly arms: THREE.Group[];
  readonly legs: THREE.Group[];
  private readonly eyes: Record<Pose["eyes"], THREE.Group>;
  private readonly mouths: Record<Pose["mouth"], THREE.Group>;
  private readonly props: Record<Prop, THREE.Group>;
  private readonly treat?: THREE.Group;

  constructor(look: Look) {
    const animal = ANIMALS[look.species];
    const coat = coatOf(look);
    const [body, head] = [new Part(), new Part()];
    const arms = SIDES.map(() => new Part());
    head.add(egg(...HEAD.size), coat.fur);
    animal.face(head, coat);
    animal.tail?.(body, coat);
    dress(look, body, arms);
    accessorise(look, head, body);

    this.head = head.build([0, 2.28, 0.05]);
    this.arms = arms.map((arm, i) => arm.build([SIDES[i] * 0.56, 1.28, 0.1]));
    this.legs = SIDES.map((side) => {
      const at: Vec = [side * 0.36, 0.55, 0.04];
      const foot = limb(look, "feet");
      return new Part()
        .add(pill(0.2, 0.12), foot, [0, -0.2, 0])
        .add(egg(0.27, 0.19, 0.36), foot, [0, -0.36, 0.1])
        .build(at);
    });
    this.eyes = buildEyes(look);
    this.mouths = buildMouths(look);
    // The same three things for everybody: only their place is copied, not their shape.
    props ??= buildProps();
    this.props = { mug: props.mug.clone(), can: props.can.clone(), laptop: props.laptop.clone() };
    this.arms[1].add(this.props.mug, this.props.can);
    const treat = TREATS[look.species];
    if (treat) {
      const part = new Part();
      treat(part);
      this.treat = part.build([0, -0.62, 0.16]);
      this.arms[0].add(this.treat);
    }
    this.head.add(...Object.values(this.eyes), ...Object.values(this.mouths));
    this.root.add(body.build(), this.props.laptop, this.head, ...this.arms, ...this.legs);
  }

  pose({ nod, turn, lean, left: reach, right, legs, eyes, mouth, hold, busy }: Pose) {
    const carries = !!this.treat && !busy;
    // An arm with something in it is held up in front, not left to hang.
    const left: Pose["left"] = carries && reach[1] < 1 ? [0.75 + reach[0] * 0.25, 0.5] : reach;
    this.head.rotation.set(nod, turn, lean);
    [left, right].forEach(([forward, out], i) => {
      const arm = this.arms[i];
      arm.rotation.set(-forward, 0, SIDES[i] * out);
      // A raised arm reaches, or it would be lost behind these big heads.
      const stretch = Math.max(0, Math.min(1, (out - 1) * 1.2));
      // Not with something in its hand, which would stretch as well.
      arm.scale.y = 1 + (carries && i === 0 ? 0 : 0.5 * stretch);
    });
    this.legs.forEach((leg, i) => (leg.rotation.x = -legs[i]));
    // What a hand holds stays upright.
    for (const prop of [this.props.mug, this.props.can]) prop.rotation.set(right[0], 0, -right[1]);
    if (this.treat) {
      this.treat.visible = carries;
      this.treat.rotation.set(left[0], 0, left[1]);
    }
    pick(this.eyes, eyes);
    pick(this.mouths, mouth);
    pick(this.props, hold);
  }
}
