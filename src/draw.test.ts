import { beforeEach, expect, test, vi } from "vitest";
import { draw } from "./draw";

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: store.set.bind(store) });
});

test("ne retombe pas sur les derniers tirages", () => {
  const pool = ["a", "b", "c", "d", "e", "f"];
  let last: string[] = [];
  for (let i = 0; i < 200; i++) {
    const item = draw(pool, (x) => x);
    expect(last).not.toContain(item);
    last = [item, ...last].slice(0, 3);
  }
  expect(draw(["seule"], (x) => x)).toBe("seule");
  expect(draw(["seule"], (x) => x)).toBe("seule");
});
