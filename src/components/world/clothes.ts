/** Outfits and extras. Anything here fits every animal, because they share one body. */
import type { BufferGeometry } from "three";
import type { Look } from "@/lib/ui/botLook";
import { ANIMALS, HEAD, limb } from "./animals";
import { dome, egg, pill, pointed, ring, rod, shade, tube, turned, type Part, type Vec } from "./shapes";

const { PI } = Math;
const SIDES = [-1, 1] as const;

export function dress(look: Look, body: Part, arms: Part[]) {
  const { outfit, color, accent } = look;
  const dark = shade(color, -0.18);
  const top = outfit === "dungarees" ? accent : color;
  body.add(
    turned([
      [0.02, 0.34],
      [0.55, 0.35],
      [0.8, 0.45],
      [0.82, 0.7],
      [0.74, 1.04],
      [0.58, 1.38],
      [0.37, 1.58],
      [0.02, 1.62],
    ]).scale(1, 1, 0.9),
    top,
  );
  body.add(ring(0.74, 0.1).scale(1, 0.9, 1.1), outfit === "dungarees" ? color : dark, [0, 0.49, 0], [PI / 2, 0, 0]);
  arms.forEach((arm) => {
    if (outfit === "tee")
      arm.add(pill(0.15, 0.36), limb(look, "hands"), [0, -0.3, 0]).add(egg(0.22, 0.24, 0.22), color);
    else arm.add(pill(0.18, 0.32), top, [0, -0.24, 0]);
    arm.add(egg(0.19), limb(look, "hands"), [0, -0.58, 0]);
    if (outfit === "jumper") arm.add(ring(0.165, 0.05), accent, [0, -0.3, 0], [PI / 2, 0, 0]);
  });
  switch (outfit) {
    case "hoodie":
      body.add(ring(0.5, 0.18).scale(1.14, 1, 1), color, [0, 1.5, -0.06], [PI / 2 - 0.25, 0, 0]);
      body.add(egg(0.54, 0.4, 0.3), color, [0, 1.42, -0.54]);
      body.add(egg(0.38, 0.19, 0.08), dark, [0, 0.8, 0.69], [-0.12, 0, 0]);
      for (const side of SIDES)
        body
          .paint(
            tube(
              [
                [side * 0.16, 1.34, 0.64],
                [side * 0.19, 1.18, 0.72],
                [side * 0.17, 1.02, 0.77],
              ],
              0.03,
            ),
            "#ffffff",
          )
          .paint(egg(0.05, 0.06, 0.05), "#ffd042", [side * 0.17, 0.99, 0.78]);
      break;
    case "shirt":
      for (const side of SIDES)
        body.add(egg(0.24, 0.1, 0.07), "#ffffff", [side * 0.2, 1.36, 0.6], [-0.4, side * 0.3, side * 0.5]);
      body.add(egg(0.09, 0.08, 0.07), accent, [0, 1.27, 0.68]);
      body.add(pointed(0.1, 0.42).rotateZ(PI), accent, [0, 1.24, 0.62], [-0.2, 0, 0]);
      break;
    case "dungarees":
      body.add(
        turned([
          [0.02, 0.33],
          [0.57, 0.34],
          [0.83, 0.45],
          [0.85, 0.7],
          [0.8, 0.92],
        ]).scale(1, 1, 0.91),
        color,
      );
      body.add(egg(0.42, 0.32, 0.12), color, [0, 1.02, 0.6], [-0.24, 0, 0]);
      for (const side of SIDES)
        body
          .add(
            tube(
              [
                [side * 0.32, 1.12, 0.6],
                [side * 0.4, 1.42, 0.42],
                [side * 0.36, 1.58, 0.05],
                [side * 0.36, 1.35, -0.5],
                [side * 0.3, 0.95, -0.7],
              ],
              0.06,
            ),
            color,
          )
          .paint(egg(0.07, 0.07, 0.04), "#ffd042", [side * 0.3, 1.14, 0.68]);
      break;
    case "jumper":
      body.add(ring(0.42, 0.12).scale(1.05, 1, 1), accent, [0, 1.5, 0], [PI / 2, 0, 0]);
      for (const [r, y] of [
        [0.8, 0.72],
        [0.71, 1.04],
      ])
        body.add(ring(r, 0.05).scale(1, 0.9, 1.4), accent, [0, y, 0], [PI / 2, 0, 0]);
      break;
    case "tee":
      body.add(egg(0.2, 0.2, 0.05), accent, [0, 0.98, 0.68], [-0.2, 0, 0]);
      break;
    case "jacket":
      body.add(egg(0.27, 0.56, 0.12), accent, [0, 0.96, 0.62], [-0.2, 0, 0]);
      body.add(ring(0.46, 0.13).scale(1.05, 1, 1), dark, [0, 1.48, -0.02], [PI / 2 - 0.15, 0, 0]);
      for (const side of SIDES) body.paint(egg(0.045), "#ffd042", [side * 0.38, 0.86, 0.66]);
  }
}

export function accessorise({ extra, color, accent, species }: Look, head: Part, body: Part) {
  const [w, h, d] = HEAD.size;
  // Eyes on top of the head leave room for a small hat between them.
  const small = ANIMALS[species].eyes ? 0.5 : 1;
  const hat = (shape: BufferGeometry, tint: string, [x, y, z]: Vec, turn?: Vec) =>
    head.add(shape.scale(small, small, small), tint, [x, y * small + (1 - small) * 1.02, z * small], turn);
  switch (extra) {
    case "glasses": {
      const { eyes } = ANIMALS[species];
      for (const side of SIDES) {
        const [x, y, z] = eyes ? [side * 0.58, 0.78, 0.64] : [side * 0.46, 0.02, 0.98];
        head.add(ring(0.32, 0.026), "#ffc531", [x, y, z], [0, side * (eyes ? 0.05 : 0.3), 0]);
      }
      const [y, z] = eyes ? [0.8, 0.64] : [0.06, 1.05];
      head.add(rod(0.026, 0.026, eyes ? 0.5 : 0.28), "#ffc531", [0, y, z], [0, 0, PI / 2]);
      break;
    }
    case "headphones":
      head.add(ring(1.16, 0.07, PI).scale(1.05, 0.92, 1), "#3d3a55", [0, 0.02, 0]);
      for (const side of SIDES)
        head
          .add(egg(0.16, 0.34, 0.3), "#3d3a55", [side * 1.18, 0, 0.02])
          .add(egg(0.12, 0.24, 0.22), accent, [side * 1.29, 0, 0.02]);
      break;
    case "beanie":
      hat(dome(w * 1.03, h * 1.1, d * 1.05, 0.98), accent, [0, 0.03, -0.06]);
      hat(ring(0.98, 0.1).scale(1.03, 0.82, 1), shade(accent, -0.16), [0, 0.6, -0.07], [PI / 2 - 0.12, 0, 0]);
      hat(egg(0.2), color, [0, 1.16, -0.06]);
      break;
    case "cap":
      hat(dome(w * 1.03, h * 1.1, d * 1.05, 0.98), color, [0, 0.03, -0.06]);
      hat(egg(0.62, 0.06, 0.42), shade(color, -0.18), [0, 0.66, 0.84], [0.2, 0, 0]);
      hat(egg(0.1, 0.07, 0.1), accent, [0, 1.09, -0.06]);
      break;
    case "bow":
      for (const side of SIDES)
        head.add(egg(0.23, 0.17, 0.1), accent, [0.5 + side * 0.2, 0.84, 0.42], [-0.3, 0, side * 0.3 - 0.35]);
      head.add(egg(0.1), shade(accent, -0.16), [0.5, 0.84, 0.5]);
      break;
    case "scarf":
      body.add(ring(0.5, 0.17).scale(1.1, 1, 1), accent, [0, 1.52, 0.02], [PI / 2 - 0.08, 0, 0]);
      body.add(pill(0.15, 0.34).scale(1, 1, 0.55), accent, [-0.3, 1.14, 0.7], [-0.2, 0, -0.14]);
      break;
  }
}
