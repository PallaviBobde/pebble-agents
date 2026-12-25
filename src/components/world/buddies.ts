import * as THREE from "three";
import type { Mood } from "@/lib/ui/presence";
import { botHash, lookOf } from "@/lib/ui/botLook";
import { Character, type Action } from "./character";
import { canRender, dispose, draw, light, show } from "./stage";

/** What a single character is up to outside the office. */
export interface Act {
  mood: Mood | "greet" | "connect" | "connected";
  /** Turned toward somebody beside them, in radians. */
  face?: number;
}

const DOING: Record<Exclude<Act["mood"], "idle">, Action> = {
  think: "think",
  work: "type",
  talk: "talk",
  ask: "raise",
  done: "cheer",
  oops: "sad",
  sleep: "sleep",
  greet: "wave",
  connect: "plug",
  connected: "cheer",
};
/** With nothing to do they play. Standing about is part of it. */
const PLAY: Action[] = ["stand", "wave", "stand", "hop", "dance", "stand", "run", "stretch", "stand", "cheer"];
const TURN_SECONDS = 2.6;

const pointer = { x: 0, y: 0, moved: -Infinity };
if (typeof window !== "undefined")
  window.addEventListener(
    "pointermove",
    (e) => Object.assign(pointer, { x: e.clientX, y: e.clientY, moved: performance.now() }),
    { passive: true },
  );

/** Head and shoulders for a round avatar, or the whole body. */
function frame(kind: "face" | "body", wide = false) {
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 50);
  if (kind === "face") {
    camera.position.set(0, 0.98, 2.95);
    camera.lookAt(0, 0.83, 0);
  } else {
    camera.position.set(0, 1.0, wide ? 3.9 : 4.1);
    camera.lookAt(0, wide ? 0.74 : 0.66, 0);
  }
  return camera;
}

/** A picture of the same character, for places too small to see it move. */
const portraits = new Map<string, string>();
export function portrait(name: string): string | undefined {
  const key = name.trim().toLowerCase();
  if (!portraits.has(key) && canRender()) {
    const scene = new THREE.Scene();
    light(scene);
    const body = new Character(lookOf(name));
    body.update(0, 0, "stand");
    scene.add(body.root);
    const canvas = document.createElement("canvas");
    draw({ canvas, scene, camera: frame("face") }, 128, 128);
    dispose(scene);
    portraits.set(key, canvas.toDataURL());
  }
  return portraits.get(key);
}

/** Put a living character in a canvas. Returns how to poke it and how to stop. */
export function perform(canvas: HTMLCanvasElement, name: string, kind: "face" | "body", act: () => Act) {
  if (!canRender()) return undefined;
  const scene = new THREE.Scene();
  light(scene);
  const small = kind === "face";
  const body = new Character(lookOf(name), small ? 8 : 16);
  scene.add(body.root);
  const cables = act().mood === "connect" || act().mood === "connected" ? new Cables() : undefined;
  if (cables) scene.add(cables.root);
  if (!small) {
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(0.34, 32).rotateX(-Math.PI / 2).scale(1, 1, 0.7),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false }),
    );
    ground.position.y = 0.002;
    scene.add(ground);
  }
  const seed = botHash(name) % PLAY.length;
  let turn = 0;
  let poked = 0;
  const stop = show({
    canvas,
    scene,
    camera: frame(kind, !!cables),
    update: (dt, time) => {
      const { mood, face = 0 } = act();
      let action = mood === "idle" ? PLAY[(Math.floor(time / TURN_SECONDS) + seed) % PLAY.length] : DOING[mood];
      if (poked === -1) poked = time + 1.6;
      if (time < poked) action = "cheer";
      const k = dt ? 1 - Math.exp(-dt * 8) : 1;
      const watching = dt > 0 && !small && performance.now() - pointer.moved < 4000;
      const box = watching ? canvas.getBoundingClientRect() : undefined;
      const toward = (n: number) => Math.max(-1, Math.min(1, n / 420));
      body.gaze.x += ((box ? toward(pointer.x - box.x - box.width / 2) : 0) - body.gaze.x) * k;
      body.gaze.y += ((box ? toward(pointer.y - box.y - box.height / 3) : 0) - body.gaze.y) * k;
      turn += ((action === "run" ? 0.9 * Math.sin(time * 2) : face) - turn) * k;
      body.root.rotation.y = turn;
      body.update(dt, time, action);
      cables?.update(dt, time, mood === "connected");
    },
  });
  return { stop, poke: () => (poked = -1) };
}

/** Two cables, held up and about to meet. */
class Cables {
  readonly root = new THREE.Group();
  private readonly ends: THREE.Group[];
  private gap = 0.16;

  constructor() {
    const cable = new THREE.MeshStandardMaterial({ color: 0x4f8df5, roughness: 0.75 });
    const plug = new THREE.MeshStandardMaterial({ color: 0xff8a3d, roughness: 0.45 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xf4d9a0, roughness: 0.25, metalness: 0.4 });
    this.ends = [-1, 1].map((side) => {
      const end = new THREE.Group();
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.16, 0, 0),
        new THREE.Vector3(side * 0.34, -0.03, 0.02),
        new THREE.Vector3(side * 0.62, -0.26, 0.05),
        new THREE.Vector3(side * 1.05, -0.2, 0),
        new THREE.Vector3(side * 2.4, 0.1, 0),
      ]);
      const across = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y = 0) => {
        const part = new THREE.Mesh(geometry.rotateZ(Math.PI / 2), material);
        part.position.set(side * x, y, 0);
        end.add(part);
      };
      end.add(new THREE.Mesh(new THREE.TubeGeometry(path, 40, 0.032, 12), cable));
      across(new THREE.CapsuleGeometry(0.058, 0.09, 6, 18), plug, 0.09);
      if (side < 0)
        for (const y of [-0.025, 0.025]) across(new THREE.CylinderGeometry(0.01, 0.01, 0.07, 10), metal, 0, y);
      this.root.add(end);
      return end;
    });
    this.root.position.set(0, 0.5, 0.42);
  }

  update(dt: number, time: number, joined: boolean) {
    const want = joined ? 0 : 0.11 + 0.055 * Math.sin(time * 2.4);
    this.gap += (want - this.gap) * (dt ? 1 - Math.exp(-dt * 7) : 1);
    this.ends[0].position.x = -this.gap;
    this.ends[1].position.x = this.gap;
    this.root.position.y = 0.5 + (dt ? 0.012 * Math.sin(time * 2) : 0);
  }
}
