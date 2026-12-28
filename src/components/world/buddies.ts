import type { Mood } from "@/lib/ui/presence";
import { botHash, lookOf } from "@/lib/ui/botLook";
import { drawPerson, type Action } from "./person";
import { canDraw, ready, show } from "./stage";

/** What a single character is up to outside the office. */
export interface Act {
  mood: Mood | "greet" | "connect" | "connected";
  /** Turned toward somebody beside them. */
  face?: "left" | "right";
}

const DOING: Record<Act["mood"], Action> = {
  idle: "stand",
  think: "think",
  work: "type",
  talk: "talk",
  ask: "raise",
  done: "cheer",
  oops: "sad",
  sleep: "sleep",
  greet: "wave",
  connect: "stand",
  connected: "cheer",
};

/** How much of a character shows, in its own pixels: head and shoulders, or everything and room to jump. */
const FACE = 22;
const BODY = 42;

function drawFace(g: CanvasRenderingContext2D, name: string, action: Action, time: number) {
  const { width, height } = g.canvas;
  // Whole pixels stay crisp; the circle hides what is left over.
  const scale = Math.max(1, Math.round(height / FACE));
  g.setTransform(scale, 0, 0, scale, Math.round(width / 2), Math.round((height - 22 * scale) / 2));
  drawPerson(g, lookOf(name), 0, 32, "down", action, time);
}

/** One still picture, for places too small to see it move. */
export function portrait(canvas: HTMLCanvasElement, name: string) {
  const g = canDraw() && ready(canvas, window.devicePixelRatio || 1);
  if (g) drawFace(g, name, "stand", 1);
}

/** Put a living character in a canvas. Returns how to poke it and how to stop. */
export function perform(canvas: HTMLCanvasElement, name: string, kind: "face" | "body", act: () => Act) {
  if (!canDraw()) return undefined;
  const seed = (botHash(name) % 100) / 10;
  let poked = -Infinity;
  let gap = 14;
  const view = {
    canvas,
    frame: (g: CanvasRenderingContext2D, dt: number, time: number) => {
      const { mood, face = "down" } = act();
      const cheering = performance.now() - poked < 1600;
      // Now and then somebody with nothing to do waves.
      const idle = mood === "idle" && dt > 0 && (time + seed) % 11 < 1.4;
      const action = cheering ? "cheer" : idle ? "wave" : DOING[mood];
      const t = dt ? time + seed : 1;
      if (kind === "face") {
        // Only expressions: there is no room for arms or confetti in a circle.
        drawFace(g, name, action === "talk" || action === "sad" || action === "sleep" ? action : "stand", t);
        return false;
      }
      const { width, height } = g.canvas;
      const scale = Math.max(1, Math.floor(height / BODY));
      g.setTransform(scale, 0, 0, scale, Math.round(width / 2), height - 3 * scale);
      drawPerson(g, lookOf(name), 0, 0, face, action, t);
      if (mood === "work" && !cheering) laptop(g, t);
      if (mood === "connect" || mood === "connected") {
        const want = mood === "connected" ? 0 : 11 + 5 * Math.sin(t * 2.4);
        gap += (want - gap) * (dt ? 1 - Math.exp(-dt * 7) : 1);
        cables(g, Math.round(gap), width / scale);
      }
      return action === "cheer" || mood === "connect" || mood === "connected";
    },
  };
  return { stop: show(view), poke: () => (poked = performance.now()) };
}

/** Seen from behind the lid, held at the waist. */
function laptop(g: CanvasRenderingContext2D, time: number) {
  g.fillStyle = "#2b2733";
  g.fillRect(-9, -14, 18, 11);
  g.fillStyle = "#b4bccb";
  g.fillRect(-8, -13, 16, 9);
  g.fillStyle = "#dfe4ec";
  g.fillRect(-8, -13, 16, 1);
  g.fillStyle = Math.floor(time * 3) % 2 ? "#4f8df5" : "#86b3ff";
  g.fillRect(-1, -9, 2, 2);
}

/** A plug and a socket about to meet. */
function cables(g: CanvasRenderingContext2D, gap: number, width: number) {
  const y = -13;
  const rect = (color: string, x: number, top: number, w: number, h: number) => {
    g.fillStyle = color;
    g.fillRect(x, top, w, h);
  };
  for (const side of [-1, 1]) {
    const block = (color: string, from: number, top: number, w: number, h: number) =>
      rect(color, side < 0 ? -from - w - gap : from + gap, top, w, h);
    block("#2b2733", 11, y + 1, width, 4);
    block("#4f8df5", 11, y + 2, width, 2);
    block("#2b2733", 0, y - 2, 12, 10);
    block("#ff8a3d", 1, y - 1, 10, 8);
    block("#ffb27a", 1, y - 1, 10, 2);
  }
  if (gap > 1) for (const top of [y, y + 4]) rect("#f4d9a0", -gap, top, 4, 2);
}
