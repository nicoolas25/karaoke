import { expect, test } from "vitest";
import { stopLine } from "./stop";

// Une ligne toutes les 4 s, et 40 s de musique après la ligne 4.
const lines = Array.from({ length: 10 }, (_, i) => ({ t: i * 4 + (i > 4 ? 40 : 0), text: "des mots pour chanter" }));
const hidden = [2, 3, 4, 5, 6, 7, 8, 9];

test("trouve la ligne de fin d'après le temps de chant, sans la musique", () => {
  expect(stopLine(lines, hidden, 8)).toBe(3);
  expect(stopLine(lines, hidden, 22)).toBe(6);
});

test("reste dans la chanson", () => {
  expect(stopLine(lines, hidden, 0)).toBe(2);
  expect(stopLine(lines, hidden, 900)).toBe(9);
});
