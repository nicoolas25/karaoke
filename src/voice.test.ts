import { expect, test } from "vitest";
import { lineStarts, STEP, sungTime } from "./voice";

/** Volume d'un chant : des durées en secondes, silence puis voix, en alternance. */
const sing = (...times: number[]) => times.flatMap((s, i) => Array(Math.round(s / STEP)).fill(i % 2 ? 0.5 : 0.01));

test("retrouve les lignes malgré des silences et un débit inégal", () => {
  const starts = lineStarts(sing(1, 2, 0.5, 4.4, 3, 1.8, 0.4, 2), [5, 10, 5, 5]);
  [1, 3.5, 10.9, 13.1].forEach((t, i) => expect(starts[i]).toBeCloseTo(t, 1));
});

test("sans silence entre les lignes, les répartit selon leur longueur", () => {
  expect(lineStarts(sing(0, 12), [5, 10, 5]).map(Math.round)).toEqual([0, 3, 9]);
});

test("un enregistrement vide ne casse rien", () => {
  expect(lineStarts([], [5, 5])).toEqual([0, 0]);
});

test("le temps de chant ignore les longues hésitations", () => {
  expect(sungTime(sing(5, 3, 0.5, 2, 20, 4, 8))).toBeCloseTo(10.5, 0);
  expect(sungTime([])).toBe(0);
});
