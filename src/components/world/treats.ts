/** The favourite thing each animal carries. Drawn round the hand that holds it, and put away when both hands are busy. */
import type { Species } from "@/lib/ui/botLook";
import { egg, pointed, ring, rod, slab, tube, type Part, type Vec } from "./shapes";

const { PI, cos, sin } = Math;

/** A flower facing the viewer, with its middle at `at`. */
export function flower(part: Part, [x, y, z]: Vec, size: number, petals: string) {
  for (let i = 0; i < 5; i++) {
    const turn = (i / 5) * PI * 2 + PI / 2;
    part.add(egg(size, size, size * 0.5), petals, [x + cos(turn) * size * 1.1, y + sin(turn) * size * 1.1, z]);
  }
  part.add(egg(size * 0.75, size * 0.75, size * 0.6), "#ffd042", [x, y, z + size * 0.35]);
}

const leaf = (part: Part, color: string, at: Vec, turn: number, long = 0.24) =>
  part.add(egg(long, long * 0.42, 0.05), color, at, [0, 0, turn]);

/** The cat keeps a pencil behind an ear and the elephant a flower in its trunk: those are part of their heads. */
export const TREATS: Partial<Record<Species, (part: Part) => void>> = {
  fox: (part) => {
    part.add(rod(0.06, 0.07, 0.5), "#8a5238", [0, 0.1, 0]);
    part.add(ring(0.27, 0.05), "#ffc531", [0, 0.6, 0]);
    part.paint(egg(0.24, 0.24, 0.02), "#d3f1ff", [0, 0.6, 0]);
    part.paint(egg(0.04, 0.1, 0.01), "#ffffff", [-0.1, 0.68, 0.03], [0, 0, -0.5]);
  },
  bear: (part) => {
    part.add(egg(0.33, 0.3, 0.3), "#ffb52e", [0, 0.1, 0.08]);
    part.add(rod(0.25, 0.25, 0.1), "#fff1dc", [0, 0.38, 0.08]);
    part.add(egg(0.2, 0.08, 0.2), "#ff8f1f", [0, 0.44, 0.08]);
    part.paint(egg(0.17, 0.12, 0.03), "#fff1dc", [0, 0.1, 0.375]);
    part.paint(egg(0.06, 0.06, 0.02), "#ff8f1f", [0, 0.1, 0.41]);
  },
  rabbit: (part) => {
    part.add(rod(0.17, 0.03, 0.66), "#ff8a2b", [0, 0.02, 0.08]);
    part.add(egg(0.17, 0.1, 0.17), "#ff8a2b", [0, 0.35, 0.08]);
    for (const turn of [-0.5, 0, 0.5]) leaf(part, "#4fb860", [-sin(turn) * 0.2, 0.56, 0.08], turn + PI / 2, 0.2);
  },
  frog: (part) => {
    part.add(egg(0.42, 0.34, 0.06), "#3f9a4a", [0, 0.16, 0.04]);
    part.paint(pointed(0.09, 0.26), "#2f7d3c", [0, 0.2, 0.05], [0, 0, 0.7]);
    flower(part, [0.06, 0.14, 0.16], 0.12, "#ff9fc4");
  },
  panda: (part) => {
    const turn = 0.22;
    part.add(rod(0.085, 0.085, 1.5), "#7ccf5f", [0, 0.2, 0.08], [0, 0, turn]);
    for (const along of [-0.35, 0.1, 0.55])
      part.add(ring(0.085, 0.025), "#4fa845", [-sin(turn) * along, 0.2 + along, 0.08], [PI / 2, turn, 0]);
    leaf(part, "#4fb860", [-0.42, 0.9, 0.1], -0.5, 0.27);
    leaf(part, "#62c96b", [-0.44, 0.62, 0.1], 0.3, 0.24);
    leaf(part, "#4fb860", [0.02, 0.98, 0.1], 0.7, 0.22);
  },
  koala: (part) => {
    part.add(
      tube(
        [
          [0, -0.25, 0.06],
          [-0.04, 0.3, 0.06],
          [-0.16, 0.8, 0.06],
        ],
        0.04,
      ),
      "#8a6a4a",
    );
    for (const [x, y, turn] of [
      [-0.24, 0.3, 0.5],
      [0.14, 0.44, -0.5],
      [-0.32, 0.62, 0.4],
      [0.06, 0.74, -0.6],
      [-0.2, 0.96, -1.2],
    ])
      part.add(egg(0.19, 0.13, 0.05), "#6fc3a0", [x, y, 0.08], [0, 0, -turn]);
  },
  raccoon: (part) => {
    part.add(egg(0.34, 0.34, 0.09), "#e0a058", [0, 0.16, 0.1]);
    for (const [x, y] of [
      [-0.14, 0.26],
      [0.1, 0.3],
      [0.16, 0.08],
      [-0.06, 0.04],
      [-0.2, 0.08],
    ])
      part.paint(egg(0.05, 0.05, 0.03), "#6b3a26", [x, y, 0.185]);
  },
  owl: (part) => {
    const turn: Vec = [0, 0, 0.12];
    part.add(slab(0.5, 0.62, 0.16), "#e8505b", [0, 0.16, 0.06], turn);
    part.paint(slab(0.05, 0.54, 0.14), "#fff6e4", [0.26, 0.19, 0.06], turn);
    flower(part, [0, 0.18, 0.16], 0.06, "#ffe1a3");
  },
  dog: (part) => {
    const turn = 0.5;
    part.add(rod(0.09, 0.09, 0.5), "#fff6e4", [0, 0.1, 0.1], [0, 0, turn]);
    for (const end of [-1, 1])
      for (const side of [-1, 1])
        part.add(egg(0.13), "#fff6e4", [
          -sin(turn) * 0.28 * end + cos(turn) * 0.1 * side,
          0.1 + cos(turn) * 0.28 * end + sin(turn) * 0.1 * side,
          0.1,
        ]);
  },
  penguin: (part) => {
    part.add(egg(0.2, 0.36, 0.1), "#6cc4ff", [0, 0.2, 0.1]);
    part.add(pointed(0.17, 0.2), "#4a9fe0", [0, -0.3, 0.05]);
    part.paint(egg(0.1, 0.2, 0.05), "#d9f1ff", [0.06, 0.14, 0.17]);
    part.paint(egg(0.035), "#2a1a2e", [-0.06, 0.38, 0.19]);
  },
  mouse: (part) => {
    part.add(pointed(0.36, 0.52), "#ffd042", [0.04, -0.04, 0.04], [0, 0, 0.35]);
    for (const [x, y, size] of [
      [-0.06, 0.12, 0.07],
      [0.14, 0.14, 0.05],
      [-0.08, 0.32, 0.04],
    ])
      part.paint(egg(size, size, 0.02), "#e59f1c", [x, y, 0.225]);
  },
};
