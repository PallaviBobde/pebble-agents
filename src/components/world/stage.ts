import * as THREE from "three";

/**
 * One WebGL context draws every 3D view in the app and copies each into its own
 * canvas. Browsers allow only a handful of contexts, and a chat, a header and
 * the office can all be on screen together.
 */
export interface View {
  canvas: HTMLCanvasElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Move things on. `dt` is 0 when the person asked for reduced motion. */
  update: (dt: number, time: number) => void;
}

const FRAME_MS = 1000 / 45;
const MAX_PIXEL_RATIO = 2;
/** A full-window office at retina size is more pixels than a small laptop can fill smoothly. */
const MAX_PIXELS = 1.5e6;

let renderer: THREE.WebGLRenderer | null | undefined;
const views = new Set<View>();
const onScreen = new WeakSet<Element>();
let frame = 0;
let last = 0;

/** Null where WebGL is missing (tests, very old machines): callers show a drawn face instead. */
function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer !== undefined) return renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setScissorTest(true);
  } catch {
    renderer = null;
  }
  return renderer;
}

export const canRender = () => typeof WebGL2RenderingContext !== "undefined" && getRenderer() !== null;

const stillness = typeof window === "undefined" ? undefined : window.matchMedia?.("(prefers-reduced-motion: reduce)");

const watcher =
  typeof IntersectionObserver === "undefined"
    ? undefined
    : new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (e.isIntersecting) onScreen.add(e.target);
          else onScreen.delete(e.target);
        }
      });

function fitTo(camera: THREE.PerspectiveCamera, width: number, height: number) {
  if (!height || camera.aspect === width / height) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

/** Draw a scene into a canvas of `width` × `height` device pixels. */
export function draw({ canvas, scene, camera }: Omit<View, "update">, width: number, height: number) {
  const gl = getRenderer();
  const context = canvas.getContext("2d");
  if (!gl || !context || !width || !height) return;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const buffer = gl.domElement;
  fitTo(camera, width, height);
  if (buffer.width < width || buffer.height < height)
    gl.setSize(Math.max(buffer.width, width), Math.max(buffer.height, height), false);
  gl.setViewport(0, 0, width, height);
  gl.setScissor(0, 0, width, height);
  gl.setClearColor(0x000000, 0);
  gl.render(scene, camera);
  context.clearRect(0, 0, width, height);
  context.drawImage(buffer, 0, buffer.height - height, width, height, 0, 0, width, height);
}

function tick(now: number) {
  frame = requestAnimationFrame(tick);
  if (now - last < FRAME_MS - 2) return;
  const dt = stillness?.matches ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  for (const view of views) {
    if (watcher && !onScreen.has(view.canvas)) continue;
    const { clientWidth: w, clientHeight: h } = view.canvas;
    fitTo(view.camera, w, h);
    view.update(dt, now / 1000);
    const scale = Math.min(ratio, Math.sqrt(MAX_PIXELS / (w * h || 1)));
    draw(view, Math.round(w * scale), Math.round(h * scale));
  }
}

/** Keep a view drawn until the returned function is called. */
export function show(view: View): () => void {
  views.add(view);
  watcher?.observe(view.canvas);
  if (views.size === 1) {
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  return () => {
    views.delete(view);
    watcher?.unobserve(view.canvas);
    if (views.size === 0) cancelAnimationFrame(frame);
    dispose(view.scene);
  };
}

export function dispose(scene: THREE.Object3D) {
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o instanceof THREE.InstancedMesh) o.dispose();
    o.geometry.dispose();
    for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
  });
}

/** Soft daylight with one key light. */
export function light(scene: THREE.Scene, shadow = 0) {
  scene.add(new THREE.HemisphereLight(0xfff6ec, 0x8a86a8, 2.1));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.3);
  key.position.set(-3, 6, 5);
  scene.add(key, key.target);
  if (shadow) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -shadow, right: shadow, top: shadow, bottom: -shadow, far: 80 });
  }
  return key;
}
