import { useEffect, useRef } from "react";
import clsx from "clsx";
import { lookOf } from "@/lib/ui/botLook";
import type { Act } from "./world/buddies";
import { canDraw } from "./world/stage";

/** At this size and up a face is alive; below it, movement would only be noise. */
const LIVE_SIZE = 34;

function useCharacter(name: string, kind: "face" | "body", act: Partial<Act>, live = true) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef(act);
  const stage = useRef<{ poke: () => void }>(undefined);
  useEffect(() => {
    now.current = act;
  });
  useEffect(() => {
    const el = canvas.current;
    if (!el || !canDraw()) return;
    let stop: (() => void) | undefined;
    let gone = false;
    // The 3D engine is big, so it loads with the first character. Without it names remain.
    import("./world/buddies").then(
      ({ perform, portrait }) => {
        if (gone) return;
        if (!live) return portrait(el, name);
        const show = perform(el, name, kind, () => ({ mood: "idle", ...now.current }));
        stage.current = show;
        stop = show.stop;
      },
      () => undefined,
    );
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
  const { canvas } = useCharacter(name, "face", { mood }, size >= LIVE_SIZE);
  return (
    <span
      aria-hidden
      className={clsx("bot-face", className)}
      style={{ width: size, height: size, "--coat": lookOf(name).color } as React.CSSProperties}
    >
      <canvas ref={canvas} />
    </span>
  );
}

/** A whole character, alive: it works, talks and celebrates. Click it and it jumps for joy. */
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
