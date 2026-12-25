import { expect, test } from "vitest";
import { pointsFor, rescale } from "./points";

test("points de l'émission selon le nombre de mots", () => {
  expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 15].map((n) => pointsFor(n))).toEqual([10, 10, 20, 30, 30, 40, 40, 50, 50, 50]);
  expect(pointsFor(5, true)).toBe(15);
});

test("convertit les anciens records", () => {
  // 10 mots avec les initiales valaient autant que 5 mots sans : l'historique tranche.
  expect(rescale(50, [{ total: 10, hint: true }])).toBe(25);
  expect(rescale(50, [{ total: 5 }])).toBe(30);
  expect(rescale(150, [])).toBe(50);
  expect(rescale(25, [])).toBe(15);
  expect(rescale(80, [{ total: 3 }])).toBe(50);
  expect(rescale(0, [])).toBe(0);
});
