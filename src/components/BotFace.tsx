import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { lookOf } from "@/lib/ui/botLook";
import type { Act } from "./world/buddies";

/** Three.js is large, so it arrives after the page does. Without WebGL there is nothing to fetch it for. */
const world = () => (typeof WebGL2RenderingContext === "undefined" ? undefined : import("./world/buddies"));

/** At this size and up a face is alive; below it, movement would only be noise. */
const LIVE_SIZE = 34;

function useCharacter(name: string, kind: "face" | "body", act: Act, live = true) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef(act);
  const stage = useRef<{ poke: () => void }>(undefined);
  useEffect(() => {
    now.current = act;
  });
  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    if (live)
      void world()?.then(({ perform }) => {
        if (gone || !canvas.current) return;
        const show = perform(canvas.current, name, kind, () => now.current);
        stage.current = show;
        stop = show?.stop;
      });
    return () => {
      gone = true;
      stop?.();
    };
  }, [name, kind, live]);
  return { canvas, poke: () => stage.current?.poke() };
}

/** The same face follows an assistant from discovery to chat. */
export function BotFace({
  name,
  size = 32,
  mood = "idle",
  className,
}: {
  name: string;
  size?: number;
  mood?: Act["mood"];
  className?: string;
}) {
  const live = size >= LIVE_SIZE;
  const { canvas } = useCharacter(name, "face", { mood }, live);
  const [picture, setPicture] = useState<string>();
  useEffect(() => {
    let gone = false;
    if (!live) void world()?.then(({ portrait }) => !gone && setPicture(portrait(name)));
    return () => {
      gone = true;
    };
  }, [name, live]);
  return (
    <span
      aria-hidden
      className={clsx("bot-face", className)}
      style={{ width: size, height: size, "--coat": lookOf(name).color } as React.CSSProperties}
    >
      {live ? <canvas ref={canvas} /> : picture && <img src={picture} alt="" />}
    </span>
  );
}

/** A whole character, alive: it plays, works, talks and looks at the pointer. Click it and it jumps for joy. */
export function Buddy({
  name,
  mood = "idle",
  face,
  says,
  className,
}: Partial<Act> & { name: string; says?: string; className?: string }) {
  const { canvas, poke } = useCharacter(name, "body", { mood, face });
  return (
    <span aria-hidden className={clsx("relative flex flex-col items-center", className)}>
      {says && <span className="bubble bubble-above">{says}</span>}
      <canvas ref={canvas} onClick={poke} className="h-full w-full" />
    </span>
  );
}

/** A pack's team at a glance: overlapping faces, then "+n". */
export function BotStack({
  agents,
  size = 22,
  max = 3,
}: {
  agents: { id: string; name: string }[];
  size?: number;
  max?: number;
}) {
  const shown = agents.slice(0, max);
  const more = agents.length - shown.length;
  return (
    <span className="flex shrink-0 items-center" aria-hidden>
      {shown.map((a, i) => (
        <span
          key={a.id}
          className={clsx("flex rounded-full ring-2 ring-bg", i > 0 && "-ml-2")}
          style={{ zIndex: max - i }}
        >
          <BotFace name={a.name} size={size} />
        </span>
      ))}
      {more > 0 && <span className="ml-1 font-mono text-[10px] text-ink-3">+{more}</span>}
    </span>
  );
}
