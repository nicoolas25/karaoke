import { expect, test } from "vitest";
import { level, measure } from "./difficulty";

const verse = [
  "Le vent se lève sur la colline",
  "Un berger compte ses moutons blancs",
  "La rivière emporte un chapeau",
];
const song = [...verse, ...verse, ...verse].map((text, i) => ({ t: 4 * i, text }));

test("measure compte les mots, les répétitions et le débit", () => {
  expect(measure(song)).toEqual([54, 18, 90]);
  // Une longue pause ne change pas le débit.
  expect(measure(song.map((l, i) => ({ ...l, t: l.t + (i > 4 ? 60 : 0) })))![2]).toBe(90);
  expect(measure(song.slice(0, 2))).toBeNull();
});

test("plus de texte ou plus vite : plus difficile", () => {
  expect(level([200, 100, 80])).toBe("facile");
  expect(level([300, 180, 110])).toBe("moyenne");
  expect(level([600, 400, 200])).toBe("difficile");
});
