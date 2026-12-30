/** One clock for every character and office on screen. */
export interface View {
  canvas: HTMLCanvasElement;
  /**
   * Move things on and draw them, `ratio` canvas pixels to a CSS pixel. `dt` is 0 when the
   * person asked for reduced motion. Returns whether anything is travelling.
   */
  frame: (context: CanvasRenderingContext2D, dt: number, time: number, ratio: number) => boolean;
}

/** Smooth while something travels. A character standing still changes only a few times a second. */
const MOVING_MS = 1000 / 60;
const STILL_MS = 1000 / 15;

const views = new Map<View, { last: number; moving: boolean }>();
const onScreen = new WeakSet<Element>();
let request = 0;

/** False in tests and anywhere else without a canvas: callers show names and buttons alone. */
export const canDraw = () => typeof CanvasRenderingContext2D !== "undefined";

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

/** Match the canvas to its size on the page. */
export function ready(canvas: HTMLCanvasElement, ratio: number): CanvasRenderingContext2D | null {
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  const context = canvas.getContext("2d");
  if (!context || !width || !height) return null;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, width, height);
  context.imageSmoothingEnabled = false;
  return context;
}

function tick(now: number) {
  request = requestAnimationFrame(tick);
  if (document.hidden) return;
  const ratio = window.devicePixelRatio || 1;
  for (const [view, state] of views) {
    if (watcher && !onScreen.has(view.canvas)) continue;
    // Two milliseconds early is on time: displays do not keep exact hours.
    if (now - state.last < (state.moving ? MOVING_MS : STILL_MS) - 2) continue;
    const dt = stillness?.matches ? 0 : Math.min(0.1, (now - state.last) / 1000);
    state.last = now;
    const context = ready(view.canvas, ratio);
    if (context) state.moving = view.frame(context, dt, now / 1000, ratio);
  }
}

/** Ask for the next frame at once, when a person is dragging or zooming. */
export function hurry(view: View) {
  const state = views.get(view);
  if (state) state.moving = true;
}

/** Keep a view drawn until the returned function is called. */
export function show(view: View): () => void {
  views.set(view, { last: performance.now() - STILL_MS, moving: true });
  watcher?.observe(view.canvas);
  if (views.size === 1) request = requestAnimationFrame(tick);
  return () => {
    views.delete(view);
    watcher?.unobserve(view.canvas);
    if (views.size === 0) cancelAnimationFrame(request);
  };
}
