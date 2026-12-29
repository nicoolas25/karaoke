import { expect, test } from "vitest";
import { aimAt, hash, locate, refresh } from "./aim";
import type { Play } from "./history";

const line = (text: string, i: number) => ({ t: i * 4, text });
const lines = ["un chat dort", "il s'amuse d'un rien", "la nuit tombe", "il s'amuse d'un rien"].map(line);
// Ancien compte : « s'amuse » et « d'un » étaient chacun un seul mot.
const old = { line: 3, from: 1, size: 3, hash: hash(["s'amuse", "d'un", "rien"]) };
const today = aimAt(3, 1, ["s'", "amuse", "d'", "un", "rien"]);

test("retrouve un passage joué avec l'ancien compte des mots, à sa place", () => {
  expect(locate(lines, old)).toEqual({ line: 3, from: 1, last: 3, words: ["s'", "amuse", "d'", "un", "rien"] });
  expect(locate(lines, today)).toEqual(locate(lines, old));
  expect(locate(lines, { ...old, hash: "x" })).toBeNull();
});

test("l'historique passe au nouveau compte sans changer les scores", () => {
  const play: Play = { date: 1, song: "a|b", video: "v", right: 3, total: 3, aim: old };
  expect(refresh([play, { ...play, song: "c|d" }], "a|b", lines)).toEqual([
    { ...play, aim: today },
    { ...play, song: "c|d" },
  ]);
});
