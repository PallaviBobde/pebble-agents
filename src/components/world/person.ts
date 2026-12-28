import type { Look } from "@/lib/ui/botLook";
import type { Direction } from "./layout";
import { FIGURE_H, FIGURE_W, OUTLINE, coatOf, paintFigure, type Expression } from "./figure";

export type Action =
  | "stand"
  | "walk"
  | "type"
  | "think"
  | "talk"
  | "listen"
  | "wave"
  | "raise"
  | "cheer"
  | "sad"
  | "sleep"
  | "drink"
  | "water";

interface Pose {
  /** Which foot is up: 0 is neither. */
  step: number;
  /** Pixels off the ground. */
  up: number;
  arms: number;
  eyes: Expression["eyes"];
  mouth: Expression["mouth"];
}

/** How a body is held, from what it is doing and the time. */
export function poseFor(action: Action, time: number): Pose {
  const pose: Pose = { step: 0, up: 0, arms: 0, eyes: time % 3.7 < 0.14 ? "shut" : "open", mouth: "smile" };
  switch (action) {
    case "walk": {
      const beat = Math.floor(time * 8) % 4;
      return { ...pose, step: [0, 1, 0, 2][beat], up: beat % 2 };
    }
    case "type":
      return { ...pose, up: Math.floor(time * 7) % 3 === 0 ? 1 : 0 };
    case "talk":
      return { ...pose, mouth: (Math.floor(time * 7) % 5) % 2 ? "open" : "smile" };
    case "wave":
      return { ...pose, arms: 1 };
    case "raise":
      return { ...pose, arms: 1, up: time % 1.6 < 0.3 ? 2 : 0 };
    case "cheer":
      return { ...pose, arms: 2, up: Math.round(Math.abs(Math.sin(time * 7)) * 6) };
    case "sad":
      return { ...pose, mouth: "frown" };
    case "sleep":
      return { ...pose, eyes: "shut", up: time % 3 < 1.5 ? 0 : -1 };
    default:
      return pose;
  }
}

const drawn = new WeakMap<Look, Map<string, HTMLCanvasElement>>();

/** Every frame is painted once, then copied. */
function sprite(look: Look, expression: Expression): HTMLCanvasElement {
  let frames = drawn.get(look);
  if (!frames) drawn.set(look, (frames = new Map()));
  const key = Object.values(expression).join();
  let canvas = frames.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = FIGURE_W;
    canvas.height = FIGURE_H;
    const g = canvas.getContext("2d")!;
    paintFigure(look, expression).forEach((color, i) => {
      if (!color) return;
      g.fillStyle = color;
      g.fillRect(i % FIGURE_W, Math.floor(i / FIGURE_W), 1, 1);
    });
    frames.set(key, canvas);
  }
  return canvas;
}

const CONFETTI = ["#ffd93d", "#ff6b6b", "#6bcb77", "#4d96ff", "#f6a6ff"];

export function cup(g: CanvasRenderingContext2D, x: number, y: number) {
  g.fillStyle = "#f2ede2";
  g.fillRect(x, y - 4, 5, 4);
  g.fillStyle = "#4f8df5";
  g.fillRect(x, y - 2, 5, 1);
  g.fillStyle = "#cfc8ba";
  g.fillRect(x + 5, y - 3, 1, 2);
}

/** Draw somebody with their feet at `x`, `y`, in map pixels. */
export function drawPerson(
  g: CanvasRenderingContext2D,
  look: Look,
  x: number,
  y: number,
  face: Direction,
  action: Action,
  time: number,
) {
  const pose = poseFor(action, time);
  const top = y - FIGURE_H - pose.up;
  const left = x - FIGURE_W / 2;
  g.fillStyle = "rgb(20 22 30 / 0.2)";
  g.fillRect(x - 6, y - 1, 12, 2);
  g.fillRect(x - 4, y - 2, 8, 4);
  // A raised arm goes behind the body, so it grows out of the shoulder.
  for (let i = 0; i < pose.arms; i++) {
    const sway = action === "wave" && Math.floor(time * 5) % 2 ? 1 : 0;
    const ax = left + (i ? 1 - sway : 16 + sway);
    g.fillStyle = OUTLINE;
    g.fillRect(ax - 1, top + 9, 5, 15);
    g.fillStyle = look.color;
    g.fillRect(ax, top + 14, 3, 9);
    g.fillStyle = coatOf(look).fur;
    g.fillRect(ax, top + 10, 3, 4);
  }
  const image = sprite(look, {
    view: face === "up" ? "back" : face === "down" ? "front" : "side",
    step: pose.step,
    eyes: pose.eyes,
    mouth: pose.mouth,
  });
  if (face === "left") {
    g.save();
    g.translate(x, 0);
    g.scale(-1, 1);
    g.drawImage(image, -FIGURE_W / 2, top);
    g.restore();
  } else g.drawImage(image, left, top);

  if (action === "drink") cup(g, face === "left" ? left + 2 : left + 11, top + 23);
  if (action === "water") {
    g.fillStyle = "#5b8bd0";
    g.fillRect(left + 12, top + 17, 6, 5);
    g.fillRect(left + 17, top + 15, 2, 3);
    g.fillStyle = "#9fd0f5";
    for (let i = 0; i < 4; i++) g.fillRect(left + 18 + (i % 2), top + 13 - ((time * 9 + i * 3) % 10), 1, 2);
  }
  if (action === "think")
    for (let i = 0; i < 3; i++) {
      const lift = Math.floor(time * 4) % 4 === i ? 1 : 0;
      g.fillStyle = OUTLINE;
      g.fillRect(x - 6 + i * 4, top - 6 - lift, 4, 4);
      g.fillStyle = "#fff";
      g.fillRect(x - 5 + i * 4, top - 5 - lift, 2, 2);
    }
  if (action === "raise") {
    g.fillStyle = OUTLINE;
    g.fillRect(x - 3, top - 11, 5, 10);
    g.fillStyle = "#ffc53d";
    g.fillRect(x - 2, top - 10, 3, 5);
    g.fillRect(x - 2, top - 4, 3, 2);
  }
  if (action === "sad") {
    g.fillStyle = "#7cc0f5";
    g.fillRect(left + 15, top + 6 + ((time * 6) % 6), 2, 3);
  }
  if (action === "cheer")
    for (let i = 0; i < 12; i++) {
      const t = (time * 0.8 + i * 0.29) % 1;
      g.fillStyle = CONFETTI[i % CONFETTI.length];
      g.globalAlpha = 1 - t;
      g.fillRect(Math.round(x + (((i * 7) % 29) - 14) * (0.4 + t)), Math.round(y - 38 - 10 * t + 34 * t * t), 2, 2);
      g.globalAlpha = 1;
    }
}
