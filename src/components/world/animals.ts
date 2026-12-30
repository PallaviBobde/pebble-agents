/** What makes each animal itself: colours, ears, markings and tail. The body and how it moves are in figure.ts. */
import type { Look, Species } from "@/lib/ui/botLook";
import { flower } from "./treats";
import { egg, onto, pointed, rod, spot, tube, type Part, type Surface, type Vec } from "./shapes";

export const HEAD: Surface = { at: [0, 0, 0], size: [1.2, 0.96, 0.95] };
export const INK = "#2a1a2e";
const BLUSH = "#ff9d95";
const PINK = "#ffa9a8";

export interface Coat {
  fur: string;
  /** Muzzle and tail tip. */
  pale: string;
  /** Markings: ear tips, masks and patches. */
  mark: string;
}

export interface Animal {
  coats: Coat[];
  /** Hands and feet. Fur unless it says otherwise. */
  hands?: keyof Coat;
  feet?: keyof Coat | `#${string}`;
  /** Where the eyes are drawn, and how far from the middle. */
  eyes?: { on: (side: number) => Surface; x: number; y: number };
  iris: string;
  /** Eyes on dark fur close with a light line. */
  masked?: boolean;
  beak?: boolean;
  /** Where the mouth is, and how wide, when not in the usual place. */
  mouth?: { x?: number; y?: number; wide?: number };
  /** Ears, markings and nose, onto the head. */
  face: (head: Part, coat: Coat) => void;
  tail?: (body: Part, coat: Coat) => void;
}

const SIDES = [-1, 1] as const;
const paint = (head: Part, color: string, x: number, y: number, rx: number, ry: number, lift = 1.008, turn = 0) =>
  head.paint(spot(HEAD, x, y, rx, ry, lift, turn), color);
const blush = (head: Part, x = 0.82, y = -0.26) => {
  for (const side of SIDES) paint(head, BLUSH, side * x, y, 0.14, 0.08, 1.014);
};
const muzzle = (head: Part, color: string, wide = 0.36) => {
  for (const side of SIDES) paint(head, color, side * wide * 0.66, -0.42, wide, 0.29, 1.008);
};
const nose = (head: Part, color = INK, w = 0.1, h = 0.07, y = -0.2) =>
  head.paint(egg(w, h, 0.07), color, onto(HEAD, 0, y));
const cones = (head: Part, w: number, h: number, color: string, inside: string, tip?: string) => {
  for (const side of SIDES) {
    const [at, turn]: [Vec, Vec] = [
      [side * 0.76, 0.5, -0.06],
      [-0.08, side * 0.15, side * -0.42],
    ];
    head.add(pointed(w, h), color, at, turn);
    head.paint(pointed(w * 0.6, h * 0.62), inside, [at[0] + side * 0.03, at[1] + 0.09, at[2] + 0.13], turn);
    if (tip) head.add(egg(0.17, 0.2, 0.15), tip, [side * (0.76 + 0.4 * h), 0.5 + 0.88 * h, 0], turn);
  }
};
const discs = (head: Part, r: number, x: number, y: number, color: string, inside?: string) => {
  for (const side of SIDES) {
    head.add(egg(r, r, 0.16), color, [side * x, y, -0.08]);
    if (inside) head.paint(egg(r * 0.62, r * 0.62, 0.1), inside, [side * x, y, 0.03]);
  }
};
const beak = (head: Part) => {
  head.add(egg(0.19, 0.12, 0.2), "#ffa726", onto(HEAD, 0, -0.24));
};
const tuft = (head: Part, color: string) => {
  for (const x of [-0.1, 0.08])
    head.add(
      tube(
        [
          [0, 0.9, 0],
          [x, 1.06, 0.02],
          [x * 2.6, 1.14, 0],
        ],
        (t) => 0.06 * (1 - t * 0.6),
      ),
      color,
    );
};
const round = (body: Part, color: string) => body.add(egg(0.2), color, [0, 0.72, -0.82]);
const long = (body: Part, thick: number, colors: string[]) => {
  const path: Vec[] = [
    [0.1, 0.5, -0.5],
    [0.5, 0.45, -0.85],
    [0.95, 0.65, -0.85],
    [1.1, 1.1, -0.75],
    [0.98, 1.5, -0.7],
  ];
  body.add(
    tube(path, (t) => thick * (0.75 + 0.5 * Math.sin(t * Math.PI))),
    colors[0],
  );
  if (colors[1]) body.add(egg(thick * 1.05, thick * 1.6, thick * 1.05), colors[1], [0.98, 1.52, -0.7]);
};

export const ANIMALS: Record<Species, Animal> = {
  cat: {
    coats: [
      { fur: "#ff9d3f", pale: "#fff1dc", mark: "#e66d22" },
      { fur: "#93a0bd", pale: "#eef1f8", mark: "#66718f" },
      { fur: "#fbe6c8", pale: "#fffaf0", mark: "#d6a06c" },
    ],
    hands: "pale",
    iris: "#a4513a",
    face: (head, { fur, pale, mark }) => {
      cones(head, 0.36, 0.7, fur, PINK);
      // A pencil behind the ear, always to hand.
      const turn: Vec = [0.5, 0, -1];
      const along = (n: number): Vec => [1 + n * 0.84, 0.5 + n * 0.47, 0.42 + n * 0.26];
      head.add(rod(0.075, 0.075, 0.72), "#ffd042", along(0), turn);
      head.add(rod(0.002, 0.075, 0.2), "#fff1dc", along(0.45), turn);
      head.paint(egg(0.04), INK, along(0.53));
      head.add(rod(0.08, 0.08, 0.15), "#ff9c97", along(-0.42), turn);
      muzzle(head, pale);
      nose(head);
      blush(head);
      for (const x of [-0.22, 0, 0.22]) paint(head, mark, x, x ? 0.7 : 0.66, 0.05, x ? 0.12 : 0.17);
      for (const side of SIDES)
        for (const y of [-0.02, -0.17]) paint(head, mark, side * 1.07, y, 0.1, 0.032, 1.012, side * 0.12);
    },
    tail: (body, { fur, pale }) => long(body, 0.14, [fur, pale]),
  },
  fox: {
    coats: [
      { fur: "#ff7a35", pale: "#fff3e4", mark: "#57323a" },
      { fur: "#dbe7f5", pale: "#ffffff", mark: "#7f93b5" },
    ],
    hands: "mark",
    feet: "mark",
    iris: "#b0702c",
    face: (head, { fur, pale, mark }) => {
      cones(head, 0.4, 0.86, fur, pale, mark);
      for (const side of SIDES) paint(head, pale, side * 0.62, -0.42, 0.5, 0.3, 1.008, side * 0.35);
      paint(head, pale, 0, -0.5, 0.36, 0.3, 1.01);
      nose(head, INK, 0.13, 0.09);
      blush(head, 0.78);
    },
    tail: (body, { fur, pale }) => long(body, 0.27, [fur, pale]),
  },
  bear: {
    coats: [
      { fur: "#b0713f", pale: "#f4d3a4", mark: "#8a522b" },
      { fur: "#e9b068", pale: "#fff0d0", mark: "#c98a42" },
    ],
    iris: "#8a4b32",
    face: (head, { fur, pale }) => {
      discs(head, 0.34, 0.86, 0.68, fur, pale);
      paint(head, pale, 0, -0.38, 0.44, 0.34);
      nose(head, INK, 0.15, 0.1);
      blush(head);
    },
    tail: (body, { fur }) => round(body, fur),
  },
  rabbit: {
    coats: [
      { fur: "#fff6f2", pale: "#ffffff", mark: "#ead3cc" },
      { fur: "#d8ab82", pale: "#fbecd9", mark: "#b98a60" },
    ],
    iris: "#d0567c",
    face: (head, { fur, pale }) => {
      for (const side of SIDES) {
        head.add(egg(0.23, 0.56, 0.15), fur, [side * 0.44, 1.14, -0.08], [-0.1, 0, side * -0.16]);
        head.paint(egg(0.13, 0.4, 0.1), PINK, [side * 0.45, 1.16, 0.0], [-0.1, 0, side * -0.16]);
      }
      muzzle(head, pale, 0.3);
      nose(head, "#f0718a", 0.08, 0.06);
      blush(head);
    },
    tail: (body, { pale }) => round(body, pale),
  },
  frog: {
    coats: [
      { fur: "#77cf62", pale: "#dcf7b4", mark: "#3f9a4a" },
      { fur: "#4cc4ab", pale: "#d0f7e4", mark: "#2c8a78" },
    ],
    eyes: { on: (side) => ({ at: [side * 0.56, 0.72, 0.2], size: [0.42, 0.42, 0.42] }), x: 0.02, y: 0.04 },
    iris: "#c98a1e",
    mouth: { wide: 2 },
    face: (head, { fur, pale, mark }) => {
      for (const side of SIDES) {
        head.add(egg(0.42), fur, [side * 0.56, 0.72, 0.2]);
        head.paint(egg(0.035, 0.03, 0.03), mark, onto(HEAD, side * 0.1, 0.02));
      }
      paint(head, pale, 0, -0.6, 0.72, 0.28);
      blush(head, 0.82, -0.12);
    },
  },
  panda: {
    coats: [{ fur: "#ffffff", pale: "#ffffff", mark: "#4a4468" }],
    hands: "mark",
    feet: "mark",
    iris: "#8466dd",
    masked: true,
    face: (head, { mark }) => {
      discs(head, 0.34, 0.82, 0.72, mark, PINK);
      for (const side of SIDES) paint(head, mark, side * 0.48, 0, 0.27, 0.35, 1.008, side * 0.5);
      nose(head, INK, 0.12, 0.08);
      blush(head, 0.84, -0.32);
    },
    tail: (body, { fur }) => round(body, fur),
  },
  koala: {
    coats: [{ fur: "#a9b4cc", pale: "#eef0f8", mark: "#7d88a5" }],
    iris: "#6b5a86",
    mouth: { y: -0.5 },
    face: (head, { fur, pale }) => {
      discs(head, 0.5, 1.02, 0.42, fur, "#ffc9cf");
      paint(head, pale, 0, -0.58, 0.42, 0.24);
      head.add(egg(0.2, 0.28, 0.14), "#4a4560", onto(HEAD, 0, -0.14));
      blush(head, 0.8, -0.3);
    },
  },
  raccoon: {
    coats: [{ fur: "#a7a5b8", pale: "#f7f4f6", mark: "#4b4660" }],
    hands: "mark",
    feet: "mark",
    iris: "#6f7fd8",
    masked: true,
    face: (head, { fur, pale, mark }) => {
      cones(head, 0.33, 0.52, fur, pale);
      for (const side of SIDES) {
        paint(head, pale, side * 0.5, 0.13, 0.52, 0.34, 1.006, side * -0.2);
        paint(head, mark, side * 0.52, -0.03, 0.44, 0.27, 1.01, side * -0.3);
      }
      paint(head, mark, 0, 0.62, 0.09, 0.26, 1.01);
      muzzle(head, pale, 0.33);
      nose(head, INK, 0.12, 0.08);
    },
    tail: (body, { fur, mark }) => {
      long(body, 0.24, [fur, mark]);
      for (const [x, y, z, turn] of [
        [0.62, 0.48, -0.86, 1.2],
        [1.05, 0.88, -0.8, 0.35],
        [1.08, 1.22, -0.74, -0.2],
      ])
        body.add(rod(0.3, 0.3, 0.12), mark, [x, y, z], [0, 0, turn]);
    },
  },
  owl: {
    coats: [
      { fur: "#b98154", pale: "#ffe9c4", mark: "#84532f" },
      { fur: "#8a8cc4", pale: "#e9e8fb", mark: "#5c5e97" },
    ],
    hands: "mark",
    feet: "#ffa726",
    iris: "#e09a1c",
    beak: true,
    mouth: { y: -0.46 },
    face: (head, { pale, mark }) => {
      for (const side of SIDES) {
        head.add(pointed(0.2, 0.44), mark, [side * 0.72, 0.62, -0.02], [-0.1, 0, side * -0.55]);
        paint(head, pale, side * 0.42, -0.02, 0.46, 0.5);
        paint(head, mark, side * 0.3, 0.6, 0.22, 0.06, 1.014, side * -0.35);
      }
      beak(head);
      blush(head, 0.72, -0.36);
    },
    tail: (body, { mark }) => body.add(egg(0.3, 0.12, 0.34), mark, [0, 0.5, -0.82], [0.5, 0, 0]),
  },
  dog: {
    coats: [
      { fur: "#f0bd7e", pale: "#fff4e0", mark: "#a5673c" },
      { fur: "#ffffff", pale: "#ffffff", mark: "#6d5a5e" },
    ],
    iris: "#7a4a34",
    face: (head, { pale, mark }) => {
      for (const side of SIDES)
        head.add(egg(0.27, 0.56, 0.17), mark, [side * 1.08, 0.12, -0.02], [0.05, side * 0.3, side * 0.32]);
      paint(head, mark, 0.48, 0.08, 0.32, 0.38, 1.006, -0.3);
      muzzle(head, pale, 0.36);
      nose(head, INK, 0.14, 0.1);
      blush(head, 0.78, -0.32);
    },
    tail: (body, { mark }) =>
      body.add(
        tube(
          [
            [0, 0.7, -0.65],
            [0.2, 0.95, -0.95],
            [0.45, 1.3, -0.95],
          ],
          (t) => 0.14 - t * 0.05,
        ),
        mark,
      ),
  },
  penguin: {
    coats: [{ fur: "#47557f", pale: "#ffffff", mark: "#333e63" }],
    hands: "mark",
    feet: "#ffa726",
    iris: "#4a7fd0",
    beak: true,
    mouth: { y: -0.46 },
    face: (head, { pale, mark }) => {
      for (const side of SIDES) paint(head, pale, side * 0.36, -0.1, 0.46, 0.58, 1.008, side * -0.12);
      paint(head, pale, 0, -0.42, 0.62, 0.38);
      tuft(head, mark);
      beak(head);
      blush(head, 0.7, -0.34);
    },
    tail: (body, { mark }) => body.add(egg(0.2, 0.1, 0.26), mark, [0, 0.45, -0.8], [0.5, 0, 0]),
  },
  mouse: {
    coats: [
      { fur: "#bdb2c8", pale: "#f6eef6", mark: "#94879f" },
      { fur: "#ebc6ac", pale: "#fff1e6", mark: "#c39877" },
    ],
    hands: "pale",
    feet: "pale",
    iris: "#7a4668",
    face: (head, { fur, pale }) => {
      discs(head, 0.56, 0.88, 0.76, fur, PINK);
      muzzle(head, pale, 0.28);
      nose(head, "#f0718a", 0.1, 0.08);
      blush(head);
    },
    tail: (body) => long(body, 0.06, ["#f3a3a8"]),
  },
  elephant: {
    coats: [
      { fur: "#86a8f7", pale: "#e4ecff", mark: "#3d4a8c" },
      { fur: "#ff9fbd", pale: "#ffe6ee", mark: "#b8507a" },
    ],
    iris: "#5a5fd0",
    mouth: { x: -0.36, y: -0.4 },
    face: (head, { fur, mark }) => {
      for (const side of SIDES) {
        head.add(egg(0.56, 0.68, 0.14), fur, [side * 1.14, 0.14, -0.12], [0, side * 0.2, side * 0.15]);
        head.paint(egg(0.36, 0.48, 0.1), PINK, [side * 1.2, 0.12, -0.02], [0, side * 0.2, side * 0.15]);
      }
      const trunk: Vec[] = [
        [0, 0, 0.8],
        [0, -0.24, 1.04],
        [0.05, -0.56, 1.14],
        [0.28, -0.8, 1.18],
        [0.58, -0.72, 1.16],
        [0.7, -0.46, 1.12],
      ];
      head.add(
        tube(trunk, (t) => 0.23 - t * 0.08),
        fur,
      );
      head.add(egg(0.15, 0.09, 0.15), PINK, [0.71, -0.43, 1.12]);
      head.add(
        tube(
          [
            [0.71, -0.46, 1.14],
            [0.8, -0.2, 1.16],
            [0.98, 0, 1.16],
          ],
          0.045,
        ),
        "#4fb860",
      );
      flower(head, [1.02, 0.1, 1.18], 0.15, "#ff6b6b");
      tuft(head, mark);
      blush(head, 0.8, -0.24);
    },
    tail: (body, { fur, mark }) => long(body, 0.06, [fur, mark]),
  },
};

export const coatOf = ({ species, coat }: Look): Coat => {
  const { coats } = ANIMALS[species];
  return coats[coat % coats.length];
};
/** The colour of somebody's hands or feet. */
export const limb = (look: Look, which: "hands" | "feet") => {
  const coat = coatOf(look);
  const color = ANIMALS[look.species][which] ?? "fur";
  return color in coat ? coat[color as keyof Coat] : color;
};
