import { describe, it, expect } from "vitest";
import { compressHistory, type Piece } from "@/lib/history/compress";

const chars = (ps: Piece[]) => ps.reduce((n, p) => n + p.text.length, 0);

describe("compressHistory", () => {
  it("passes a conversation under budget through untouched", () => {
    const h: Piece[] = [
      { role: "user", text: "hi" },
      { role: "assistant", text: "hello" },
    ];
    const out = compressHistory(h, 1_000);
    expect(out.untouched).toBe(true);
    expect(out.pieces).toEqual(h);
    // Same object identity: no rewriting when nothing needed to change.
    expect(out.pieces[1]).toBe(h[1]);
  });

  it("keeps the newest turns whole and opens on a user turn", () => {
    const h: Piece[] = [];
    for (let i = 0; i < 60; i++) {
      h.push({ role: i % 2 === 0 ? "user" : "assistant", text: `msg ${i} ` + "x".repeat(500) });
    }
    const out = compressHistory(h, 2_000);
    expect(out.pieces[0].role).toBe("user");
    expect(out.pieces[out.pieces.length - 1]).toEqual(h[h.length - 1]);
  });

  it("cuts to half the budget when it trims, so the next turn does not re-trim", () => {
    const h: Piece[] = [];
    for (let i = 0; i < 40; i++) {
      h.push({ role: i % 2 === 0 ? "user" : "assistant", text: "y".repeat(1_000) });
    }
    const budget = 5_000; // 20_000 chars
    const first = compressHistory(h, budget);
    expect(chars(first.pieces)).toBeLessThanOrEqual((budget * 4) / 2);
    // Feeding the output back must be a no-op: that is the cache win.
    const second = compressHistory(first.pieces, budget);
    expect(second.untouched).toBe(true);
  });

  it("counts elided work-log lines instead of silently losing them", () => {
    const h: Piece[] = [];
    for (let i = 0; i < 200; i++) {
      h.push({ role: "user", text: `entry ${i} ` + "w".repeat(200) });
    }
    const out = compressHistory(h, 200);
    expect(out.elided).toBeGreaterThan(0);
    expect(out.pieces.some((p) => p.text.includes("elided"))).toBe(true);
  });

  it("is deterministic: the same history compresses identically", () => {
    const h: Piece[] = Array.from({ length: 80 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      text: `item ${i} ${"q".repeat(300)}`,
      recordId: `rec-${i}`,
    }));
    const a = compressHistory(h, 3_000);
    const b = compressHistory(h, 3_000);
    expect(a.pieces).toEqual(b.pieces);
    expect(a.elided).toBe(b.elided);
  });

  it("holds its invariants across every budget from absurdly small to enormous", () => {
    // Real histories end on the user's current message.
    const h: Piece[] = Array.from({ length: 50 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      text: `m${i} ${"k".repeat(i * 17)}`,
      recordId: `rec-${i}`,
    }));
    h.push({ role: "user", text: "the newest question" });
    for (const budget of [1, 5, 50, 500, 5_000, 50_000, 500_000]) {
      const out = compressHistory(h, budget);
      // Never empty, never larger than the input.
      expect(out.pieces.length, `budget ${budget}`).toBeGreaterThan(0);
      expect(chars(out.pieces), `budget ${budget}`).toBeLessThanOrEqual(chars(h));
      if (out.untouched) {
        // Nothing was rewritten; the caller's ordering is preserved verbatim.
        expect(out.pieces, `budget ${budget}`).toEqual(h);
        continue;
      }
      // A compressed window must open on a user turn, or the API 400s.
      expect(out.pieces[0].role, `budget ${budget}`).toBe("user");
      // The newest message always survives.
      expect(out.pieces[out.pieces.length - 1].text, `budget ${budget}`).toBe(h[h.length - 1].text);
    }
  });

  it("never ends on an assistant turn even when the newest message is one", () => {
    // A history mid-turn: the last thing said was the assistant's tool call.
    const h: Piece[] = [
      { role: "user", text: "a".repeat(9_000) },
      { role: "assistant", text: "b".repeat(9_000) },
    ];
    const out = compressHistory(h, 100);
    expect(out.pieces[out.pieces.length - 1].role).toBe("user");
  });

  it("handles empty and single-message histories without throwing", () => {
    expect(compressHistory([], 100).pieces).toEqual([]);
    const one: Piece[] = [{ role: "user", text: "x".repeat(10_000) }];
    expect(compressHistory(one, 1).pieces).toHaveLength(1);
  });
});
