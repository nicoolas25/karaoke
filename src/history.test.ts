import { expect, test } from "vitest";
import { addPlay, counted, readPlays, record, withRecords, type Play } from "./history";
import type { Song } from "./songs";

const play = (date: number, right: number, more: Partial<Play> = {}): Play => ({
  date,
  song: "a|b",
  video: "x",
  right,
  total: 5,
  aim: { line: 1, from: 0, size: 5, hash: "h" },
  ...more,
});
const song = (best: number) => ({ title: "a", artist: "b", best, lines: [] }) as unknown as Song;

test("le record ne vient que des parties gagnées qui comptent", () => {
  expect(record([play(1, 5), play(2, 4)], "a|b")).toBe(30);
  expect(record([play(1, 5, { hint: true })], "a|b")).toBe(15);
  expect(record([play(1, 5, { out: true })], "a|b")).toBe(0);
});

test("le record suit les parties écartées, réintégrées ou supprimées", () => {
  const all = [play(1, 5), play(2, 5, { hint: true })];
  const less = [play(1, 5, { out: true }), all[1]];
  expect(withRecords([song(30)], all, less)[0].best).toBe(15);
  expect(withRecords([song(15)], less, all)[0].best).toBe(30);
  expect(withRecords([song(30)], all, [])[0].best).toBe(0);
  // Un record d'avant l'historique reste.
  expect(withRecords([song(80)], all, [])[0].best).toBe(80);
});

test("corriger une partie ne change pas si elle compte", () => {
  const plays = addPlay([], play(1, 3), true);
  expect(counted(plays)).toEqual([]);
  expect(addPlay(plays, play(1, 4), false)).toEqual([play(1, 4, { out: true })]);
});

test("garde les mots justes d'une chanson entière", () => {
  const whole = { from: 2, to: 4, missed: [], words: 0 };
  const play = { date: 1, song: "a|b", video: "v", right: 0, total: 1, whole };
  expect(readPlays([play])).toEqual([play]);
  expect(readPlays([{ ...play, whole: { ...whole, words: "x" } }])[0].whole).toEqual({ from: 2, to: 4, missed: [] });
});
