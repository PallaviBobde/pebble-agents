import type { Look } from "@/lib/ui/botLook";
import type { Direction } from "./layout";
import { poseFor, type Action, type Prop } from "./pose";
import { FRAME, pictureOf } from "./render";

export type { Action };

/** Map pixels to a figure unit: everybody is about two tiles tall. */
export const UNIT = 9.4;
const INK = "#2a2040";
/** Sideways is only partly turned, so there is always a face to see. */
const YAW: Record<Direction, number> = { down: 0, right: 1.05, left: -1.05, up: Math.PI };
/** Limbs move this many times a second, as in a drawn cartoon, so the same few pictures come round again. */
const DRAWINGS = 18;
const CONFETTI = ["#ffd93d", "#ff6b6b", "#6bcb77", "#4d96ff", "#f6a6ff"];

/** Draw somebody with their feet at `x`, `y`, in map pixels. */
export function drawPerson(
  g: CanvasRenderingContext2D,
  look: Look,
  x: number,
  y: number,
  face: Direction,
  action: Action,
  time: number,
  carry?: Prop,
) {
  const { a, b, e, f } = g.getTransform();
  const scale = Math.hypot(a, b);
  const [left, top] = [e + a * x, f + a * y];
  const reach = 60 * scale;
  // Somebody out of view costs nothing.
  if (left < -reach || top < -reach || left > g.canvas.width + reach || top > g.canvas.height + reach) return;
  const pose = poseFor(action, time);
  const limbs = poseFor(action, Math.floor(time * DRAWINGS) / DRAWINGS);
  if (carry) Object.assign(limbs, { hold: carry, right: [1.1, 0] });
  const picture = pictureOf(look, limbs, YAW[face], scale * UNIT);
  if (!picture) return;

  g.save();
  g.translate(x, y);
  const high = pose.lift * UNIT;
  g.fillStyle = "rgb(20 22 30 / 0.2)";
  g.beginPath();
  g.ellipse(0, 0, Math.max(4, 8.5 - high * 0.4), 2.8, 0, 0, Math.PI * 2);
  g.fill();

  g.save();
  g.translate(0, -high);
  g.rotate(pose.tilt);
  g.scale(UNIT * (1 - pose.stretch / 2), UNIT * (1 + pose.stretch));
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(picture, FRAME.left, -FRAME.top, FRAME.right - FRAME.left, FRAME.top - FRAME.bottom);
  g.restore();
  effects(g, action, face, time);
  g.restore();
}

/** What happens around somebody: the same for everybody. */
function effects(g: CanvasRenderingContext2D, action: Action, face: Direction, time: number) {
  const dot = (color: string, x: number, y: number, r: number, outline = 0.7) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    if (!outline) return;
    g.strokeStyle = INK;
    g.lineWidth = outline;
    g.stroke();
  };
  if (action === "think")
    for (let i = 0; i < 3; i++) dot("#ffffff", -5 + i * 5, -36 - 1.5 * Math.max(0, Math.sin(time * 4 - i)), 1.7);
  if (action === "raise") {
    g.beginPath();
    g.roundRect(-1.7, -45, 3.4, 7, 1.7);
    g.fillStyle = "#ffc53d";
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 0.8;
    g.stroke();
    dot("#ffc53d", 0, -35.6, 1.7, 0.8);
  }
  if (action === "sad" && face !== "up") {
    const fall = (time * 0.7) % 1;
    g.globalAlpha = 1 - fall;
    g.beginPath();
    const [x, y] = [7.2, -20 + fall * 8];
    g.moveTo(x, y - 2.4);
    g.quadraticCurveTo(x + 2.4, y + 1.6, x, y + 1.6);
    g.quadraticCurveTo(x - 2.4, y + 1.6, x, y - 2.4);
    g.fillStyle = "#63b8f7";
    g.fill();
  }
  if (action === "water") {
    const side = face === "left" ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      const fall = (time * 1.6 + i / 4) % 1;
      const ahead = face === "left" || face === "right" ? 11 + fall * 2 : 6;
      g.globalAlpha = 1 - fall;
      dot("#7cc8fa", side * ahead, -8 + fall * 8, 0.8, 0);
    }
  }
  if (action === "cheer")
    for (let i = 0; i < 14; i++) {
      const t = (time * 0.8 + i * 0.29) % 1;
      g.save();
      g.globalAlpha = 1 - t;
      g.translate((((i * 7) % 29) - 14) * (0.5 + t), -38 - 10 * t + 34 * t * t);
      g.rotate(t * 6 + i);
      g.fillStyle = CONFETTI[i % CONFETTI.length];
      g.beginPath();
      g.roundRect(-1.1, -0.7, 2.2, 1.4, 0.4);
      g.fill();
      g.restore();
    }
}
