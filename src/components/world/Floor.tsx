import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import clsx from "clsx";
import type { Agent, Gap } from "@/types/domain";
import { atTheTable, presenceOf, type Presence } from "@/lib/ui/presence";
import { usePresence } from "@/stores/presence";
import { useSettings } from "@/stores/settings";
import { YOU, lookOf } from "@/lib/ui/botLook";
import { Office, type Resident } from "./office";
import { roomsOf } from "./rooms";
import { canRender, show } from "./stage";

const TILT = new THREE.Vector3(0.16, 0.95, 1).normalize();
const ZOOM = { near: 0.28, far: 1.15 };

/** Through the door: lower, close enough to fill a wide window with one room. */
const DOOR = new THREE.Vector3(0.06, 0.42, 1).normalize();
const RIGHT = new THREE.Vector3(0, 1, 0).cross(TILT).normalize();
const UP = TILT.clone().cross(RIGHT);

interface Tag {
  el: HTMLElement;
  /** Room signs hold their ground; people's labels move for them. */
  fixed: boolean;
  /** Middle of the bottom edge. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Lift labels that would cover one nearer the front. Room signs stay put. */
function declutter(tags: Tag[]) {
  const people = tags.filter((t) => !t.fixed).sort((a, b) => b.y - a.y);
  people.forEach((tag, i) => {
    const inTheWay = people.slice(0, i).filter((o) => Math.abs(o.x - tag.x) < (o.w + tag.w) / 2);
    for (const o of inTheWay.sort((a, b) => b.y - a.y))
      if (tag.y > o.y - o.h - 2 && tag.y - tag.h < o.y + 2) tag.y = o.y - o.h - 3;
  });
}

/** How far back the camera must stand to see every corner of the floor. */
function fit(corners: THREE.Vector3[], camera: THREE.PerspectiveCamera): number {
  const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.9;
  return Math.max(
    ...corners.map(
      (c) => c.dot(TILT) + Math.max(Math.abs(c.dot(RIGHT)) / (tall * camera.aspect), Math.abs(c.dot(UP)) / tall),
    ),
  );
}

/**
 * The office, live. Drag to look around and scroll to zoom when it is `roam`;
 * otherwise it is a view through the door.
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
  const view = useRef({ zoom: 1, x: 0, z: 0, following: true });
  const [works] = useState(canRender);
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
            table: index < 0 ? undefined : { index, count: meeting.length },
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
    if (selected) view.current.following = true;
  }, [people, selected]);

  useEffect(() => {
    if (!works || !canvas.current || !staff) return;
    const world = new Office(
      rooms.map((r) => ({
        id: r.id,
        color: r.color,
        people: r.agents.map((a) => latest.current.people.get(a.id)!.resident),
      })),
      roam ? YOU : undefined,
    );
    office.current = world;
    world.visit(latest.current.selected);
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 200);
    const look = new THREE.Vector3();
    const at = new THREE.Vector3();
    const size = world.size();
    const corners = [-1, 1].flatMap((x) =>
      [-1, 1].flatMap((z) => [0, 2].map((y) => new THREE.Vector3((x * size.w) / 2, y - 0.35, (z * size.d) / 2))),
    );
    let distance = 0;
    const lifted = new WeakMap<HTMLElement, number>();
    const stop = show({
      canvas: canvas.current,
      scene: world.scene,
      camera,
      update: (dt, time) => {
        world.update(dt, time);
        const v = view.current;
        const whole = roam
          ? fit(corners, camera)
          : size.w / 2 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect) + size.d * 0.3;
        const id = latest.current.selected;
        const close = v.following && id && world.above(id, at);
        const k = dt ? 1 - Math.exp(-dt * 3.2) : 1;
        look.lerp(close ? at.set(at.x, 0.5, at.z + 0.8) : at.set(v.x, 0.35, v.z + (roam ? 0 : 0.7)), k);
        const want = close ? Math.min(whole, 8.5) : whole * v.zoom;
        distance = distance ? distance + (want - distance) * k : want;
        camera.position.copy(look).addScaledVector(roam ? TILT : DOOR, distance);
        camera.lookAt(look);
        tags.current?.classList.toggle("from-afar", distance > 24);
        const { clientWidth, clientHeight } = canvas.current!;
        const placed: Tag[] = [];
        for (const el of tags.current?.querySelectorAll<HTMLElement>("[data-tag]") ?? []) {
          const key = el.dataset.tag!;
          const room = key.startsWith("room:") && world.plans.find((p) => p.id === key.slice(5));
          if (room) at.set(room.x, 1.45, room.z - room.d / 2);
          else if (!world.above(key, at)) continue;
          at.project(camera);
          placed.push({
            el,
            fixed: !!room,
            x: ((at.x + 1) / 2) * clientWidth,
            y: ((1 - at.y) / 2) * clientHeight,
            w: el.offsetWidth,
            h: el.offsetHeight,
          });
        }
        declutter(placed);
        for (const { el, x: free, y: high, w, h } of placed) {
          const x = Math.max(w / 2 + 4, Math.min(clientWidth - w / 2 - 4, free));
          const y = Math.max(h + 4, high);
          const was = lifted.get(el) ?? y;
          const eased = was + (y - was) * (dt ? 1 - Math.exp(-dt * 14) : 1);
          lifted.set(el, eased);
          el.style.transform = `translate(-50%, -100%) translate(${x}px, ${eased}px)`;
        }
      },
    });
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
    const zoom = (e: WheelEvent) => {
      e.preventDefault();
      const v = view.current;
      v.following = false;
      v.zoom = Math.min(ZOOM.far, Math.max(ZOOM.near, v.zoom * Math.exp(e.deltaY * 0.002)));
    };
    el.addEventListener("wheel", zoom, { passive: false });
    return () => el.removeEventListener("wheel", zoom);
  }, [roam]);

  const drag = (e: React.PointerEvent) => {
    if (!roam || !e.buttons) return;
    const v = view.current;
    v.following = false;
    const bounds = office.current?.size();
    const limit = (n: number, max: number) => Math.min(max, Math.max(-max, n));
    v.x = limit(v.x - e.movementX * 0.022 * v.zoom, (bounds?.w ?? 0) / 2);
    v.z = limit(v.z - e.movementY * 0.03 * v.zoom, (bounds?.d ?? 0) / 2);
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
            {(names || says || !works) && <span className="person-name">{agent.name}</span>}
          </button>
        ))}
        {works && roam && (
          <span data-tag="you" className="person person-floating">
            <span className="person-name person-you">{userName || "You"}</span>
          </span>
        )}
      </div>
    </div>
  );
}
