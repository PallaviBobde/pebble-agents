import { describe, expect, it } from "vitest";
import { fit, hold, planOffice, route, type OfficePlan } from "@/components/world/layout";
import { Box3, Mesh } from "three";
import { Figure } from "@/components/world/figure";
import { ACTIONS, LOOP, poseFor } from "@/components/world/pose";
import { FRAME } from "@/components/world/render";
import { Office } from "@/components/world/office";
import { roomsOf } from "@/components/world/rooms";
import { EXTRAS, OUTFITS, SPECIES, botHash, lookOf, type Species } from "@/lib/ui/botLook";
import { atTheTable, presenceOf } from "@/lib/ui/presence";
import { marketplaceCatalog } from "@/lib/packs/seed";
import type { LiveTurn } from "@/stores/presence";

const turn = (agentId: string, extra: Partial<LiveTurn> = {}): LiveTurn => ({
  id: agentId,
  agentId,
  startedAt: 0,
  calls: [],
  saying: "",
  ...extra,
});

const plans = [[1], [2, 5], [3, 4, 5, 4, 2], [12, 1, 1, 7, 3, 9, 2]].flatMap((sizes) => {
  const rooms = sizes.map((people, i) => ({ id: `${i}`, people }));
  return [planOffice(rooms), planOffice(rooms, 96)].map((plan) => ({ plan, sizes }));
});
const spots = (plan: OfficePlan) => plan.rooms.flatMap((r) => [...r.seats, ...r.table, ...r.fun]);

describe("office layout", () => {
  it("keeps rooms apart, with a seat for everyone, for any team sizes", () => {
    for (const { plan, sizes } of plans) {
      plan.rooms.forEach((a, i) => {
        for (const b of plan.rooms.slice(i + 1))
          expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.d <= b.y || b.y + b.d <= a.y).toBe(true);
        for (const p of [...a.seats, ...a.table, ...a.fun]) {
          expect(p.x >= a.x && p.x < a.x + a.w).toBe(true);
          expect(p.y >= a.y && p.y < a.y + a.d).toBe(true);
        }
        if (i < sizes.length) expect(a.seats).toHaveLength(sizes[i]);
      });
    }
  });

  it("has a way from every seat to every place, one tile at a time and round the furniture", () => {
    for (const { plan } of plans) {
      const from = plan.rooms[0].seats[0];
      for (const to of spots(plan)) {
        for (const path of [route(plan, from, to), route(plan, to, from)]) {
          expect(path, `${to.kind} at ${to.x},${to.y}`).toBeDefined();
          const all = path!;
          for (const step of all.slice(0, -1)) expect(plan.open[step.y * plan.w + step.x]).toBe(1);
          for (let i = 1; i < all.length; i++)
            expect(Math.abs(all[i].x - all[i - 1].x) + Math.abs(all[i].y - all[i - 1].y)).toBe(1);
        }
      }
    }
  });

  it("shows the whole floor when it fits and never scrolls past the walls", () => {
    expect(fit(1040, 700, 500, 300, 2)).toBe(2);
    expect(fit(1200, 700, 500, 300, 1)).toBeCloseTo(2.333);
    expect(fit(300, 300, 900, 900, 2)).toBe(0.8);
    expect(hold(999, 1000, 600, 100, 100)).toBe(-200);
    expect(hold(-999, 1000, 2000, 100, 50)).toBe(-100);
    expect(hold(9999, 1000, 2000, 100, 50)).toBe(1050);
  });

  it("gives teams a room each and puts lone agents together", () => {
    const gaps = marketplaceCatalog().map((l) => ({ ...l.gap, id: l.gap.slug }));
    const rooms = roomsOf(gaps as never);
    expect(rooms.flatMap((r) => r.agents)).toHaveLength(gaps.flatMap((g) => g.agents).length);
    expect(rooms.filter((r) => r.agents.length > 1 || r.id === "studio")).toHaveLength(rooms.length);
  });
});

describe("life in the office", () => {
  const person = (id: string) => ({ id, look: lookOf(id), mood: "idle" as const });
  const open = () => new Office([{ id: "r", color: "#888", people: [person("a"), person("b")] }]);
  const feet = (p: { x: number; y: number }) => ({ x: (p.x + 0.5) * 16, y: (p.y + 1) * 16 - 2 });

  it("runs to the desk for work, to the table for a hand-off, and back to leisure", () => {
    const office = open();
    const [room] = office.plan.rooms;
    let time = 0;
    const live = (seconds: number) => {
      for (let t = 0; t < seconds; t += 0.04) office.update(0.04, (time += 0.04));
    };
    live(60);
    office.set({ ...person("a"), mood: "work" });
    live(12);
    expect(office.where("a")).toEqual(feet(room.seats[0]));
    office.set({ ...person("a"), mood: "talk", table: { index: 0 } });
    office.set({ ...person("b"), mood: "work", table: { index: 1 } });
    live(12);
    expect(office.where("a")).toEqual(feet(room.table[0]));
    expect(office.where("b")).toEqual(feet(room.table[1]));
    office.set(person("a"));
    office.set(person("b"));
    const { w, floor } = office.plan;
    for (let i = 0; i < 200; i++) {
      live(1);
      for (const id of ["a", "b"]) {
        const at = office.where(id)!;
        expect(floor[Math.floor((at.y - 1) / 16) * w + Math.floor(at.x / 16)]).toBe(1);
      }
    }
  });

  it("covers the same ground whatever the frame rate, and is simply there under reduced motion", () => {
    const after = (step: number, frames: number) => {
      const office = open();
      office.set({ ...person("a"), mood: "ask" });
      for (let i = 1; i <= frames; i++) office.update(step, i * step);
      return office.where("a")!;
    };
    expect(after(1 / 120, 12).x).toBeCloseTo(after(1 / 20, 2).x);
    const [room] = open().plan.rooms;
    expect(after(0, 1)).toEqual(feet({ x: room.seats[0].x + 1, y: room.seats[0].y }));
  });

  it("has one body that every animal, outfit and extra fits, doing anything, inside its picture", () => {
    const look = (species: Species, n: number) => ({
      ...lookOf("Muse"),
      species,
      coat: n,
      outfit: OUTFITS[n % OUTFITS.length],
      extra: EXTRAS[n % EXTRAS.length],
    });
    // Everybody once, and every extra on the frog, whose eyes are where a hat would go.
    const looks = [...SPECIES.map(look), ...EXTRAS.map((_, n) => look("frog", n))];
    for (const worn of looks) {
      const figure = new Figure(worn);
      for (const action of ACTIONS)
        for (const time of [0, 0.3 * LOOP, 0.7 * LOOP]) {
          figure.pose(poseFor(action, time));
          const box = new Box3();
          figure.root.updateMatrixWorld(true);
          figure.root.traverseVisible((part) => part instanceof Mesh && box.expandByObject(part));
          const { min, max } = box;
          const what = `${worn.species} with ${worn.extra}: ${action}`;
          expect(min.x > FRAME.left && max.x < FRAME.right, `${what}, ${min.x} to ${max.x}`).toBe(true);
          expect(min.y > FRAME.bottom && max.y < FRAME.top, `${what}, ${min.y} to ${max.y}`).toBe(true);
        }
    }
  });

  it("gives everybody the animal they always had, and some an elephant", () => {
    const of = (name: string) => lookOf(name).species;
    expect(["Muse", "Scout", "Smith", "Bolt", "Notes", "Frame", "Quiz"].map(of)).toEqual([
      "cat",
      "fox",
      "bear",
      "mouse",
      "fox",
      "bear",
      "rabbit",
    ]);
    expect(["Atlas", "Arch", "Drip"].map(of)).toEqual(["elephant", "elephant", "elephant"]);
    const names = Array.from({ length: 1300 }, (_, i) => `agent ${i}`);
    const moved = names.filter((name) => of(name) !== SPECIES[botHash(name) % 12]);
    expect(moved.every((name) => of(name) === "elephant")).toBe(true);
    expect(moved.length).toBeGreaterThan(50);
    expect(moved.length).toBeLessThan(160);
  });

  it("repeats every action without a jump", () => {
    for (const action of ACTIONS) expect(poseFor(action, LOOP + 1)).toEqual(poseFor(action, 1));
  });
});

describe("presence", () => {
  const agent = { id: "a", status: "active" as const };
  const nobody = { turns: [], waiting: {}, finished: {} };

  it("shows what an agent is really doing", () => {
    expect(presenceOf(agent, nobody)).toMatchObject({ mood: "idle", says: "" });
    expect(presenceOf({ ...agent, status: "paused" }, nobody).mood).toBe("sleep");
    expect(presenceOf(agent, { ...nobody, turns: [turn("a")] }).mood).toBe("think");
    expect(presenceOf(agent, { ...nobody, turns: [turn("a", { saying: "**Hello** there" })] })).toMatchObject({
      mood: "talk",
      says: "Hello there",
    });
    const ask = {
      id: "1",
      name: "ask_teammate",
      input: { teammate: "Lens", request: "x" },
      status: "running" as const,
    };
    expect(presenceOf(agent, { ...nobody, turns: [turn("a", { calls: [ask] })] }).says).toBe("Lens, can you help?");
    expect(presenceOf(agent, { ...nobody, turns: [turn("a")], waiting: { a: 1 } }).mood).toBe("ask");
    expect(presenceOf(agent, { ...nobody, finished: { a: "failed" } }).mood).toBe("oops");
  });

  it("seats a hand-off with whoever asked first", () => {
    expect(atTheTable(["a", "b", "c"], [turn("a"), turn("c", { helping: "a" }), turn("b", { helping: "a" })])).toEqual([
      "a",
      "c",
      "b",
    ]);
    expect(atTheTable(["a", "b"], [turn("a"), turn("b")])).toEqual([]);
  });
});

describe("walking over to someone", () => {
  const resident = (mood: "idle" | "work") => ({ id: "muse", look: lookOf("Muse"), mood });
  const setUp = (mood: "idle" | "work") => {
    const office = new Office(
      [{ id: "a", color: "#888888", people: [resident(mood), { ...resident("idle"), id: "b" }] }],
      {
        you: lookOf("You"),
      },
    );
    const gap = () => {
      const [you, muse] = [office.where("you")!, office.where("muse")!];
      return Math.hypot(you.x - muse.x, you.y - muse.y) / 16;
    };
    let time = 0;
    /** Moves the clock until `done`, checking that nobody ever jumps. */
    const until = (done: () => boolean, limit = 120) => {
      for (const end = time + limit; time < end && !done(); time += 1 / 30) {
        const before = [office.where("you")!, office.where("muse")!];
        office.update(1 / 30, time);
        [office.where("you")!, office.where("muse")!].forEach((p, i) =>
          expect(Math.hypot(p.x - before[i].x, p.y - before[i].y)).toBeLessThan(6),
        );
      }
      return done();
    };
    return { office, gap, until };
  };

  it("meets them on the way instead of waiting where they are headed, and they stop to talk", () => {
    const { office, gap, until } = setUp("idle");
    const desk = office.where("muse")!;
    const away = () => Math.hypot(office.where("muse")!.x - desk.x, office.where("muse")!.y - desk.y) > 24;
    expect(until(away)).toBe(true);
    office.visit("muse");
    expect(until(() => gap() < 1.6)).toBe(true);
    until(() => false, 3);
    const met = office.where("muse")!;
    // Long past any stroll or coffee: they are still here with you.
    until(() => false, 60);
    expect(office.where("muse")).toEqual(met);
    expect(gap()).toBeLessThan(1.6);
    office.visit(undefined);
    expect(until(() => gap() > 3)).toBe(true);
  });

  it("goes along with someone who has work to do", () => {
    const { office, gap, until } = setUp("idle");
    const desk = office.where("muse")!;
    until(() => Math.hypot(office.where("muse")!.x - desk.x, office.where("muse")!.y - desk.y) > 24);
    office.visit("muse");
    office.set(resident("work"));
    expect(until(() => gap() < 1.6)).toBe(true);
    until(() => false, 20);
    expect(office.where("muse")).toEqual(desk);
    expect(gap()).toBeLessThan(1.6);
  });
});
