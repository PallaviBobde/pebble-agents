import type { Mood } from "@/lib/ui/presence";
import { botHash, lookOf } from "@/lib/ui/botLook";
import { drawPerson, type Action } from "./person";
import { ready, show } from "./stage";

/** What a single character is up to outside the office. */
export interface Act {
  mood: Mood | "greet" | "connect" | "connected";
  /** Turned toward somebody beside them. */
  face?: "left" | "right";
}

const DOING: Record<Act["mood"], Action> = {
  idle: "stand",
  think: "think",
  work: "laptop",
  talk: "talk",
  ask: "raise",
  done: "cheer",
  oops: "sad",
  sleep: "sleep",
  greet: "wave",
  connect: "connect",
  connected: "cheer",
};

/** How much of a character shows, in map pixels: a head with its ears, or everything and room to jump. */
const FACE = 30;
const BODY = 50;
/** The middle of a face, above the feet. */
const CHIN_UP = 23;

function drawFace(g: CanvasRenderingContext2D, name: string, action: Action, time: number) {
  const { width, height } = g.canvas;
  const scale = height / FACE;
  g.setTransform(scale, 0, 0, scale, width / 2, height / 2 + CHIN_UP * scale);
  drawPerson(g, lookOf(name), 0, 0, "down", action, time);
}

/** One still picture, for places too small to see it move. */
export function portrait(canvas: HTMLCanvasElement, name: string) {
  const g = ready(canvas, window.devicePixelRatio || 1);
  if (g) drawFace(g, name, "stand", 1);
}

/** Put a living character in a canvas. Returns how to poke it and how to stop. */
export function perform(canvas: HTMLCanvasElement, name: string, kind: "face" | "body", act: () => Act) {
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
      const scale = height / BODY;
      g.setTransform(scale, 0, 0, scale, width / 2, height - 4 * scale);
      drawPerson(g, lookOf(name), 0, 0, face, action, t);
      if (mood === "connect" || mood === "connected") {
        const want = mood === "connected" ? 0 : 11 + 5 * Math.sin(t * 2.4);
        gap += (want - gap) * (dt ? 1 - Math.exp(-dt * 7) : 1);
        cables(g, gap, width / scale);
      }
      return action === "cheer" || mood === "connect" || mood === "connected";
    },
  };
  return { stop: show(view), poke: () => (poked = performance.now()) };
}

/** A plug and a socket about to meet. */
function cables(g: CanvasRenderingContext2D, gap: number, width: number) {
  const y = -11;
  g.strokeStyle = "#2a2040";
  g.lineWidth = 0.8;
  const block = (color: string, x: number, top: number, w: number, h: number, round: number) => {
    g.beginPath();
    g.roundRect(x, top, w, h, round);
    g.fillStyle = color;
    g.fill();
    g.stroke();
  };
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    if (side < 0 && gap > 1) for (const at of [-2.4, 1]) block("#ffe1a3", gap - 3.5, y + at, 4.5, 1.6, 0.5);
    block("#4f8df5", gap + 10, y - 1.3, width, 2.6, 1.3);
    block("#ff8a3d", gap, y - 4, 11, 8, 2.6);
    g.restore();
  }
}
