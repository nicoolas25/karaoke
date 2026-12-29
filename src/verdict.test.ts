import { expect, test } from "vitest";
import type { Gap } from "./game";
import { stopBefore, verdictAt } from "./verdict";

const line = (t: number, text: string) => ({ t, text });
const lines = [
  line(0, "Le chat dort au soleil"),
  line(3, "Le chien court au jardin"),
  line(6, "La pluie tombe ce matin"),
  line(30, "Le vent souffle sur le port"),
];
const gap = (line: number, from: number, words: string, spans = 1): Gap => ({
  line,
  from,
  words: words.split(" "),
  spans,
  t: lines[line].t,
  asked: false,
});

test("attend la ligne suivante", () => {
  expect(verdictAt(lines, gap(0, 2, "dort au soleil"))).toBe(3);
  expect(verdictAt(lines, gap(0, 3, "au soleil Le chien court au jardin", 2))).toBe(6);
});

test("n'attend pas la fin d'un passage instrumental, ni une ligne qui n'existe pas", () => {
  const long = verdictAt(lines, gap(2, 0, "La pluie tombe ce matin"));
  expect(long).toBeGreaterThan(8);
  expect(long).toBeLessThan(12);
  const last = verdictAt(lines, gap(3, 0, "Le vent souffle sur le port"));
  expect(last).toBeGreaterThan(32);
  expect(last).toBeLessThan(36);
});

test("tombe dans la ligne s'il y reste des mots", () => {
  const t = verdictAt(lines, gap(1, 0, "Le chien"));
  expect(t).toBeGreaterThan(3);
  expect(t).toBeLessThan(6);
  expect(verdictAt(lines, gap(0, 3, "au soleil Le chien", 2))).toBe(t);
});

test("s'arrête une phrase après la réponse, toujours avant le trou suivant", () => {
  const song = Array.from({ length: 10 }, (_, i) => line(3 * i, "Le chat dort au soleil"));
  const at = (i: number): Gap => ({ ...gap(0, 0, "Le chat dort au soleil"), line: i, t: 3 * i });
  // Une phrase de plus.
  expect(stopBefore(song, at(1), at(7), 0.25)).toBeCloseTo(8.7);
  // Trou dans la phrase d'après, puis juste après la réponse.
  expect(stopBefore(song, at(1), at(3), 0.25)).toBeCloseTo(7.5);
  expect(stopBefore(song, at(1), at(2), 0.25)).toBeCloseTo(5.75);
  // Rien pendant un passage instrumental.
  const gapped = [...song.slice(0, 2), ...song.slice(2).map((l) => ({ ...l, t: l.t + 30 }))];
  expect(stopBefore(gapped, at(1), { ...at(5), t: 45 }, 0.25)).toBeLessThan(12);
});
