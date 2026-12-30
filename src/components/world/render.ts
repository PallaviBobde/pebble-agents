/** Turns figures into pictures. One small WebGL canvas serves the whole app, and pictures are kept for reuse. */
import * as THREE from "three";
import type { Look } from "@/lib/ui/botLook";
import { Figure } from "./figure";
import type { Pose } from "./pose";
import { line } from "./shapes";

/** What fits in a picture, in figure units around the feet: ears, raised arms and tails. */
export const FRAME = { left: -2.1, right: 2.1, bottom: -0.45, top: 4.45 };
const WIDE = FRAME.right - FRAME.left;
const TALL = FRAME.top - FRAME.bottom;
/** Pixels to a figure unit, at most. */
const SHARPEST = 200;
/** Pixels of finished pictures to keep: about 100 MB. */
const KEEP = 24e6;
/** Looking down a little, as the office does. */
const TILT = 0.13;

interface Studio {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
}

let studio: Studio | null | undefined;
const figures = new Map<string, Figure>();
const pictures = new Map<string, HTMLCanvasElement>();
let kept = 0;

function open(): Studio | null {
  if (studio !== undefined) return studio;
  try {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(1);
    renderer.setScissorTest(true);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight("#ffffff", 2.1);
    sun.position.set(-3, 5, 6);
    scene.add(new THREE.AmbientLight("#f3e9ff", 1.3), sun);
    const camera = new THREE.OrthographicCamera(FRAME.left, FRAME.right, FRAME.top, FRAME.bottom, 0.1, 40);
    camera.position.set(0, 20 * Math.sin(TILT), 20 * Math.cos(TILT));
    camera.lookAt(0, 0, 0);
    studio = { renderer, scene, camera };
  } catch {
    // No WebGL: names and buttons remain.
    studio = null;
  }
  return studio;
}

function figureOf(look: Look): [string, Figure] {
  const key = Object.values(look).join();
  let figure = figures.get(key);
  if (!figure) figures.set(key, (figure = new Figure(look)));
  return [key, figure];
}

/** Angles close enough to look the same share a picture. Small ones can be further apart. */
function settle(pose: Pose, step: number): Pose {
  const near = (n: number) => Math.round(n / step) * step;
  const both = ([a, b]: [number, number]): [number, number] => [near(a), near(b)];
  const { nod, turn, lean, left, right, legs } = pose;
  return {
    ...pose,
    nod: near(nod),
    turn: near(turn),
    lean: near(lean),
    left: both(left),
    right: both(right),
    legs: both(legs),
  };
}

/** A picture of somebody, `yaw` radians round, at `sharpness` pixels to a figure unit or a little more. */
export function pictureOf(look: Look, pose: Pose, yaw: number, sharpness: number): HTMLCanvasElement | undefined {
  // A few fixed sizes, so zooming does not draw everybody again on every frame.
  const scale = Math.min(SHARPEST, 2 ** (Math.ceil(Math.log2(Math.max(8, sharpness)) * 3) / 3));
  const still = settle(pose, scale > 60 ? 0.015 : 0.05);
  const { nod, turn, lean, left, right, legs, eyes, mouth, hold, busy } = still;
  const [who, figure] = figureOf(look);
  const numbers = [scale, yaw, nod, turn, lean, ...left, ...right, ...legs].map((n) => n.toFixed(3));
  const key = [who, ...numbers, eyes, mouth, hold, busy].join("|");
  const ready = pictures.get(key);
  if (ready) {
    // Newest last, so the oldest go first.
    pictures.delete(key);
    pictures.set(key, ready);
    return ready;
  }
  const room = open();
  // The graphics card can drop out for a moment. Three.js picks it up again; a blank must not be kept.
  if (!room || room.renderer.getContext().isContextLost()) return undefined;
  const { renderer, scene, camera } = room;
  const [width, height] = [Math.ceil(WIDE * scale), Math.ceil(TALL * scale)];
  const source = renderer.domElement;
  if (source.width < width || source.height < height)
    renderer.setSize(Math.max(source.width, width), Math.max(source.height, height), false);
  renderer.setViewport(0, 0, width, height);
  renderer.setScissor(0, 0, width, height);
  // Never thinner than a line you can see.
  line.value = Math.max(0.034, 1.3 / scale);
  figure.pose(still);
  figure.root.rotation.y = yaw;
  scene.add(figure.root);
  renderer.render(scene, camera);
  scene.remove(figure.root);

  const picture = document.createElement("canvas");
  picture.width = width;
  picture.height = height;
  picture.getContext("2d")?.drawImage(source, 0, source.height - height, width, height, 0, 0, width, height);
  pictures.set(key, picture);
  kept += width * height;
  for (const [old, { width: w, height: h }] of pictures) {
    if (kept <= KEEP) break;
    pictures.delete(old);
    kept -= w * h;
  }
  return picture;
}
