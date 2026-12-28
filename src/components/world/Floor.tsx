import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import type { Agent, Gap } from "@/types/domain";
import { atTheTable, presenceOf, type Presence } from "@/lib/ui/presence";
import { usePresence } from "@/stores/presence";
import { useSettings } from "@/stores/settings";
import { YOU, lookOf } from "@/lib/ui/botLook";
import { BAND, TILE, ZOOM, fit, hold } from "./layout";
import { Office, type Resident } from "./office";
import { roomsOf } from "./rooms";
import { canDraw, hurry, show, type View } from "./stage";

/** Space kept clear for the title above and the hint below. */
const EDGE = { top: 92, bottom: 48, side: 16 };
/** The height of the panel for talking to somebody. */
const PANEL = 250;
/** Tiles across for the view from outside: wider than any window it is shown in. */
const WIDE = 96;

interface Eye {
  /** 0 until the canvas has a size to fit the office into. */
  zoom: number;
  /** The map pixel in the top left corner. */
  x: number;
  y: number;
  /** Set once a person has moved the view: from then on it is theirs. */
  moved: boolean;
  /** Extra height scrolled into view, so the panel does not cover who you are talking to. */
  lift: number;
}

/** Lift bubbles that would cover one nearer the front. */
function declutter(bubbles: { el: HTMLElement; x: number; y: number; w: number; h: number }[]) {
  bubbles.sort((a, b) => b.y - a.y);
  bubbles.forEach((bubble, i) => {
    const inTheWay = bubbles.slice(0, i).filter((o) => Math.abs(o.x - bubble.x) < (o.w + bubble.w) / 2);
    const from = bubble.y;
    for (const o of inTheWay.sort((a, b) => b.y - a.y))
      if (bubble.y > o.y - o.h - 2 && bubble.y - bubble.h < o.y + 2) bubble.y = o.y - o.h - 3;
    bubble.el.style.transform = bubble.y === from ? "" : `translateY(${bubble.y - from}px)`;
  });
}

/**
 * The office, live. The whole floor is in view and holds still; scroll to zoom and drag
 * to look around when it is `roam`. Otherwise it is one room, seen through the window.
 */
export function Floor({
  gaps,
  selected,
  onSelect,
  roam = false,
  names = roam,
  className,
}: {
  gaps: Gap[];
  selected?: string;
  onSelect?: (agentId: string) => void;
  roam?: boolean;
  names?: boolean;
  className?: string;
}) {
  const rooms = useMemo(() => roomsOf(gaps), [gaps]);
  const live = usePresence();
  const userName = useSettings((s) => s.userName);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const office = useRef<Office>(undefined);
  const view = useRef<View>(undefined);
  const eye = useRef<Eye>({ zoom: 0, x: 0, y: 0, moved: false, lift: 0 });
  const [works] = useState(canDraw);
  // The floor is rebuilt only when who works here changes, not when they do something.
  const staff = rooms.map((r) => `${r.id}:${r.color}:${r.agents.map((a) => `${a.id}/${a.name}`).join()}`).join("|");

  const people = useMemo(() => {
    const all = new Map<string, { agent: Agent; presence: Presence; resident: Resident }>();
    for (const room of rooms) {
      const meeting = atTheTable(
        room.agents.map((a) => a.id),
        live.turns,
      );
      for (const agent of room.agents) {
        const presence = presenceOf(agent, live);
        const index = meeting.indexOf(agent.id);
        all.set(agent.id, {
          agent,
          presence,
          resident: {
            id: agent.id,
            look: lookOf(agent.name),
            mood: presence.mood,
            table: index < 0 ? undefined : { index },
          },
        });
      }
    }
    return all;
  }, [rooms, live]);
  const latest = useRef({ people, selected });
  useEffect(() => {
    latest.current = { people, selected };
    for (const p of people.values()) office.current?.set(p.resident);
    office.current?.visit(selected);
  }, [people, selected]);

  useEffect(() => {
    if (!works || !canvas.current || !staff) return;
    const world = new Office(
      rooms.map((r) => ({
        id: r.id,
        color: r.color,
        people: r.agents.map((a) => latest.current.people.get(a.id)!.resident),
      })),
      roam ? { you: YOU } : { wide: WIDE },
    );
    office.current = world;
    world.visit(latest.current.selected);
    const { w, h } = world.size;
    const el = canvas.current;
    let shown = "";
    const place = (dt: number, ratio: number) => {
      const { clientWidth: width, clientHeight: height } = el;
      const e = eye.current;
      if (!roam) {
        const desks = world.plan.rooms[0].seats.length;
        e.zoom = Math.max(1, Math.min(fit(width, height, desks * 4 * TILE, h, ratio), height / h));
        e.x = (w * e.zoom - width) / 2;
        e.y = 0;
        return false;
      }
      if (!e.moved || !e.zoom) {
        const room = [width - 2 * EDGE.side, height - EDGE.top - EDGE.bottom] as const;
        e.zoom = fit(...room, w, h, ratio);
        e.x = e.y = -Infinity;
      }
      const at = latest.current.selected && world.where(latest.current.selected);
      e.x = hold(e.x, width, w * e.zoom, EDGE.side, EDGE.side);
      e.y = hold(e.y, height, h * e.zoom, EDGE.top, EDGE.bottom);
      const want = at ? Math.max(0, (at.y + 12) * e.zoom - e.y - (height - PANEL)) : 0;
      const gap = want - e.lift;
      e.lift = Math.abs(gap) < 0.5 ? want : e.lift + gap * (dt ? 1 - Math.exp(-dt * 7) : 1);
      return e.lift !== want;
    };
    view.current = {
      canvas: el,
      frame: (g, dt, time, ratio) => {
        const walking = world.update(dt, time);
        const easing = place(dt, ratio);
        const e = eye.current;
        const whole = (n: number) => Math.round(n * ratio) / ratio;
        const [x, y] = [whole(e.x), whole(e.y + e.lift)];
        const scale = e.zoom * ratio;
        g.setTransform(scale, 0, 0, scale, -x * ratio, -y * ratio);
        world.draw(g, time, latest.current.selected);

        const box = tags.current;
        if (!box) return walking || easing;
        const zoom = String(e.zoom);
        if (shown !== zoom) {
          shown = zoom;
          box.style.setProperty("--zoom", `${zoom}px`);
          box.classList.toggle("from-afar", e.zoom < 1.8);
        }
        const bubbles: Parameters<typeof declutter>[0] = [];
        const all = [...box.querySelectorAll<HTMLElement>("[data-tag]")].map((tag) => {
          const bubble = tag.querySelector<HTMLElement>(".bubble");
          return { tag, bubble, w: bubble?.offsetWidth ?? 0, h: bubble?.offsetHeight ?? 0 };
        });
        for (const { tag, bubble, w: bw, h: bh } of all) {
          const key = tag.dataset.tag!;
          const room = key.startsWith("room:") && world.plan.rooms.find((r) => r.id === key.slice(5));
          const at = room ? { x: (room.x + room.w / 2) * TILE, y: (room.y - BAND + 0.5) * TILE } : world.where(key);
          if (!at) continue;
          const [left, top] = [whole(at.x * e.zoom - x), whole(at.y * e.zoom - y)];
          tag.style.transform = room
            ? `translate(-50%, -50%) translate(${left}px, ${top}px)`
            : `translate(-50%, -100%) translate(${left}px, ${top}px)`;
          if (bubble) bubbles.push({ el: bubble, x: left, y: top - 32 * e.zoom, w: bw, h: bh });
        }
        declutter(bubbles);
        return walking || easing;
      },
    };
    const stop = show(view.current);
    return () => {
      stop();
      office.current = undefined;
    };
    // `staff` stands in for `rooms`, which is a new array on every change to a pack.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [works, staff, roam]);

  // React listens to wheel passively, so page scrolling could not be stopped from onWheel.
  useEffect(() => {
    const el = canvas.current;
    if (!roam || !el) return;
    const zoom = (event: WheelEvent) => {
      event.preventDefault();
      const e = eye.current;
      const box = el.getBoundingClientRect();
      const [px, py] = [event.clientX - box.x, event.clientY - box.y];
      const next = Math.min(ZOOM.most, Math.max(ZOOM.least, e.zoom * Math.exp(-event.deltaY * 0.003)));
      // Whatever is under the pointer stays under it.
      e.x = ((e.x + px) / e.zoom) * next - px;
      e.y = ((e.y + py) / e.zoom) * next - py;
      e.zoom = next;
      e.moved = true;
      if (view.current) hurry(view.current);
    };
    el.addEventListener("wheel", zoom, { passive: false });
    return () => el.removeEventListener("wheel", zoom);
  }, [roam]);

  const drag = (event: React.PointerEvent) => {
    if (!roam || !event.buttons) return;
    const e = eye.current;
    const { w, h } = office.current?.size ?? { w: 0, h: 0 };
    // With the whole floor in view there is nowhere to go, and it keeps fitting the window.
    if (w * e.zoom > event.currentTarget.clientWidth || h * e.zoom > event.currentTarget.clientHeight - EDGE.top)
      e.moved = true;
    e.x -= event.movementX;
    e.y -= event.movementY;
    if (view.current) hurry(view.current);
  };

  return (
    <div className={clsx("relative overflow-hidden", className)}>
      <canvas
        ref={canvas}
        aria-hidden
        onPointerDown={(e) => roam && e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={drag}
        className={clsx("absolute inset-0 h-full w-full", roam && "cursor-grab touch-none active:cursor-grabbing")}
      />
      <div ref={tags} className={works ? "pointer-events-none" : "flex flex-wrap gap-3 p-4"}>
        {works &&
          roam &&
          rooms.map((r) => (
            <span key={r.id} data-tag={`room:${r.id}`} className="room-sign" style={{ borderColor: r.color }}>
              {r.name}
            </span>
          ))}
        {[...people.values()].map(({ agent, presence: { mood, says } }) => (
          <button
            key={agent.id}
            data-tag={works ? agent.id : undefined}
            type="button"
            aria-label={`${agent.name}, ${agent.role}. ${says || (mood === "sleep" ? "Asleep" : "Free")}`}
            aria-pressed={onSelect ? selected === agent.id : undefined}
            onClick={() => onSelect?.(agent.id)}
            className={clsx("person", works && "person-floating")}
          >
            {says && (
              <span className={clsx("bubble", mood === "ask" && "bubble-ask", mood === "oops" && "bubble-oops")}>
                <span className="line-clamp-2">{says}</span>
              </span>
            )}
            {mood === "sleep" && <span className="zzz">z z z</span>}
            {works && <span className="person-body" />}
            {(names || says || !works) && <span className="person-name">{agent.name}</span>}
          </button>
        ))}
        {works && roam && (
          <span data-tag="you" className="person person-floating pointer-events-none">
            <span className="person-body" />
            <span className="person-name person-you">{userName || "You"}</span>
          </span>
        )}
      </div>
    </div>
  );
}
