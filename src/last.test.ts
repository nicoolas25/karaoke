import { beforeEach, expect, test, vi } from "vitest";
import { loadLast, saveLast } from "./last";
import { SETTINGS } from "./url";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  });
});

test("reprend les derniers choix", () => {
  const own = { mode: "whole", size: 9, moment: "Fin", passage: "refrain", short: true } as const;
  saveLast(own);
  expect(loadLast()).toEqual(own);
});

test("revient aux choix d'origine sans rien d'enregistré, ou si c'est illisible", () => {
  expect(loadLast()).toEqual(SETTINGS);
  store.set("partie", "n'importe quoi");
  expect(loadLast()).toEqual(SETTINGS);
});
