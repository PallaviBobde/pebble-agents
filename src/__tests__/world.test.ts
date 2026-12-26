import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { planOffice, playground, route, seatAt, tablePlace } from "@/components/world/layout";
import { poseFor, type Action } from "@/components/world/character";
import { Office } from "@/components/world/office";
import { roomsOf } from "@/components/world/rooms";
import { lookOf } from "@/lib/ui/botLook";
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

describe("office layout", () => {
  it("keeps rooms apart and everything inside its own room, for any team sizes", () => {
    for (const sizes of [[1], [2, 5], [3, 4, 5, 4, 2], [12, 1, 1, 7, 3, 9, 2]]) {
      const plans = planOffice(sizes.map((people, i) => ({ id: `${i}`, people })));
      plans.forEach((a, i) => {
        for (const b of plans.slice(i + 1))
          expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2).toBe(true);
        expect(a.desks).toHaveLength(sizes[i]);
        const ground = playground(a);
        expect(ground.right).toBeGreaterThan(ground.left + 1);
        const places = [...a.desks.map(seatAt), ...[0, 1, 2, 3].map((n) => tablePlace(a.table, n, 4))];
        for (const p of places) {
          expect(Math.abs(p.x - a.x)).toBeLessThan(a.w / 2);
          expect(Math.abs(p.z - a.z)).toBeLessThan(a.d / 2);
        }
      });
    }
  });

  it("walks round desks, never through one", () => {
    const [room] = planOffice([{ id: "r", people: 8 }]);
    for (const desk of room.desks) {
      let at = { x: room.play.left, z: room.play.front };
      for (const to of route(room, at, seatAt(desk))) {
        for (let k = 0; k <= 1; k += 0.05) {
          const p = { x: at.x + (to.x - at.x) * k, z: at.z + (to.z - at.z) * k };
          for (const d of room.desks) expect(Math.abs(p.x - d.x) < 0.55 && Math.abs(p.z - d.z) < 0.26).toBe(false);
        }
        at = to;
      }
      expect(at).toEqual(seatAt(desk));
    }
  });

  it("gives teams a room each and puts lone agents together", () => {
    const gaps = marketplaceCatalog().map((l) => ({ ...l.gap, id: l.gap.slug }));
    const rooms = roomsOf(gaps as never);
    expect(rooms.flatMap((r) => r.agents)).toHaveLength(gaps.flatMap((g) => g.agents).length);
    expect(rooms.filter((r) => r.agents.length > 1 || r.id === "studio")).toHaveLength(rooms.length);
  });
});

describe("life in the office", () => {
  it("runs to the desk for work, to the table for a hand-off, and back to play", () => {
    const person = (id: string) => ({ id, look: lookOf(id), mood: "idle" as const });
    const office = new Office([{ id: "r", color: "#888", people: [person("a"), person("b")] }], undefined, 1);
    const [room] = office.plans;
    let time = 0;
    const live = (seconds: number) => {
      for (let t = 0; t < seconds; t += 0.04) office.update(0.04, (time += 0.04));
    };
    const where = (id: string) => {
      const at = new Vector3();
      office.above(id, at);
      return at;
    };
    live(4);
    office.set({ ...person("a"), mood: "work" });
    live(8);
    expect(where("a")).toMatchObject(seatAt(room.desks[0]));
    office.set({ ...person("a"), mood: "talk", table: { index: 0, count: 2 } });
    office.set({ ...person("b"), mood: "work", table: { index: 1, count: 2 } });
    live(8);
    const { x, z } = tablePlace(room.table, 1, 2);
    expect(where("b")).toMatchObject({ x, z });
    office.set(person("a"));
    office.set(person("b"));
    live(60);
    for (const id of ["a", "b"]) {
      expect(Math.abs(where(id).x - room.x)).toBeLessThan(room.w / 2);
      expect(Math.abs(where(id).z - room.z)).toBeLessThan(room.d / 2);
    }
  });

  it("has a finite pose for every action at any moment", () => {
    const actions: Action[] = [
      "stand",
      "walk",
      "run",
      "type",
      "think",
      "talk",
      "listen",
      "wave",
      "raise",
      "cheer",
      "hop",
      "dance",
      "stretch",
      "sit",
      "sleep",
      "sad",
      "plug",
    ];
    for (const action of actions)
      for (let t = 0; t < 20; t += 0.37)
        expect(Object.values(poseFor(action, t, 0.5)).every(Number.isFinite), action).toBe(true);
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
