import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deferredStorage, flushPendingWrites, getSaveFailed, resetPendingWrites } from "@/lib/platform/persistStorage";

const NAME = "forge.test";
const DAMAGED = '{"state":{"gaps":[{"name":"My wo';
const store = deferredStorage<{ n: number }>();

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  localStorage.clear();
  localStorage.setItem(NAME, DAMAGED);
});
afterEach(() => {
  vi.restoreAllMocks();
  resetPendingWrites();
  localStorage.clear();
});

it("keeps a copy of a damaged save before starting over", () => {
  expect(store.getItem(NAME)).toBeNull();
  store.setItem(NAME, { state: { n: 1 }, version: 0 });
  flushPendingWrites();
  const copy = Object.keys(localStorage).find((k) => k.startsWith(`forge-unreadable:${NAME}:`));
  expect(localStorage.getItem(copy!)).toBe(DAMAGED);
  expect(getSaveFailed()).toBe(false);
});

it("never writes over a damaged save it could not copy, and says saving failed", () => {
  const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  expect(store.getItem(NAME)).toBeNull();
  full.mockRestore();
  store.setItem(NAME, { state: { n: 1 }, version: 0 });
  flushPendingWrites();
  expect(localStorage.getItem(NAME)).toBe(DAMAGED);
  expect(getSaveFailed()).toBe(true);
});
