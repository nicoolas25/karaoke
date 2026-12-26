import { expect, test } from "vitest";
import { byDuration, doubtful, fits, type Track } from "./lyrics";

/** Fiche dont chaque ligne dure `step` secondes, à partir de `from`. */
const track = (id: number, duration: number, step: number, from = 10, word = "ligne"): Track => ({
  id,
  trackName: "x",
  artistName: "y",
  duration,
  syncedLyrics: Array.from({ length: 20 }, (_, i) => {
    const t = from + i * step + (i % 3) * step * 0.2;
    return `[${String(Math.floor(t / 60)).padStart(2, "0")}:${(t % 60).toFixed(2).padStart(5, "0")}] ${word} ${i}`;
  }).join("\n"),
});

test("écarte une fiche au minutage faux, même si sa durée est la bonne", () => {
  const crushed = track(1, 252, 1);
  const tracks = [crushed, track(2, 253, 5), track(3, 251, 5, 12)];
  expect([...doubtful(tracks)]).toEqual([crushed]);
  expect(byDuration(tracks, 252)[0].id).toBe(2);
  expect(fits(crushed, tracks, 252)).toBe(false);
  expect(fits(tracks[1], tracks, 252)).toBe(true);
});

test("écarte une fiche tassée, même en plusieurs copies", () => {
  const copies = [track(1, 252, 1), track(2, 252, 1), track(3, 252, 1)];
  const tracks = [...copies, track(4, 253, 5), track(5, 251, 5, 12)];
  expect([...doubtful(tracks)]).toEqual(copies);
  // Une version plus rapide et plus courte est légitime.
  const short = [track(1, 150, 3), track(2, 150, 3)];
  expect(doubtful([...short, track(4, 253, 5), track(5, 251, 5)]).size).toBe(0);
});

test("ne doute pas sans preuve", () => {
  const live = track(1, 300, 6);
  // Deux fiches qui se contredisent : impossible de dire laquelle a tort.
  expect(doubtful([live, track(2, 252, 4)]).size).toBe(0);
  // Un autre texte ne prouve rien.
  expect(doubtful([live, track(2, 252, 4, 10, "vers"), track(3, 252, 4, 10, "vers")]).size).toBe(0);
  // Faute de mieux, une fiche douteuse de la bonne durée passe devant une version d'une autre durée.
  expect(byDuration([live, track(2, 252, 4), track(3, 252, 4)], 300)[0].id).toBe(1);
});
