import { expect, test, vi } from "vitest";
import { compare, fromFile, merge, toFile, type Saved } from "./backup";
import type { Play } from "./history";
import { RULES } from "./rules";
import { saveSongs, type Song } from "./songs";

const lines = [
  { t: 10, text: "Le vent se lève", lrc: "Le vent se couche" },
  { t: 14, text: "Un berger compte ses moutons" },
];
const song = (title: string, more: Partial<Song> = {}): Song => ({
  videoId: title.padEnd(11, "x"),
  title,
  artist: "Les Chats",
  lines,
  offset: 0,
  best: 0,
  asked: ["un berger compte"],
  ...more,
});
const play = (date: number): Play => ({
  date,
  song: "a|Les Chats",
  video: "axxxxxxxxxx",
  right: 2,
  total: 3,
  aim: { line: 1, from: 0, size: 3, hash: "abc" },
});
const saved = (songs: Song[], plays: Play[] = [], rules = RULES): Saved => ({
  songs,
  plays,
  rules,
  matches: [],
  display: { layout: "small", zoom: 120 },
});

test("la sauvegarde ne contient aucune parole et redonne tout le reste", () => {
  const text = toFile(saved([song("a", { offset: 1.5, best: 40, saved: 5 })], [play(1)], { ...RULES, lead: 1 }));
  expect(text).not.toMatch(/vent|berger/i);
  const back = fromFile(text);
  expect(back.songs[0]).toMatchObject({ title: "a", offset: 1.5, best: 40, saved: 5, lines: [], print: [2, 10, 14] });
  expect(back.plays).toEqual([play(1)]);
  expect(back.display).toEqual({ layout: "small", zoom: 120 });
  expect(back.rules).toEqual({ ...RULES, lead: 1 });
});

test("un fichier non valable est refusé, et ses éléments abîmés ignorés", () => {
  for (const bad of ["", "null", "[]", '{"app":"x"}']) expect(() => fromFile(bad)).toThrow(/sauvegarde/);
  const file = JSON.parse(toFile(saved([song("a")], [play(1)])));
  expect(() => fromFile(JSON.stringify({ ...file, version: 9 }))).toThrow(/récente/);
  const messy = { ...file, songs: [...file.songs, null, { videoId: "<b>" }], plays: [...file.plays, 3, { date: 1 }] };
  expect(fromFile(JSON.stringify({ ...messy, rules: null, display: { layout: "x", zoom: 9999 } }))).toMatchObject({
    plays: [play(1)],
    rules: RULES,
    display: { zoom: 150 },
  });
  expect(fromFile(JSON.stringify(messy)).songs).toHaveLength(1);
});

test("réunir garde le calage le plus récent, le meilleur score et toutes les parties", () => {
  const own = saved(
    [song("a", { offset: 1, best: 50, saved: 1 }), song("b", { offset: 3, saved: 9 })],
    [play(1), play(3)],
  );
  const other = fromFile(
    toFile(
      saved(
        [song("a", { offset: 2, best: 20, saved: 2 }), song("b", { offset: 4, saved: 8 }), song("c")],
        [play(1), play(2)],
      ),
    ),
  );
  const both = merge(own, other);
  expect(both.songs.map((s) => [s.title, s.offset, s.best])).toEqual([
    ["a", 2, 50],
    ["b", 3, 0],
    ["c", 0, 0],
  ]);
  // Mêmes paroles : pas besoin de les retélécharger.
  expect(both.songs[0].lines).toBe(lines);
  expect(both.plays.map((p) => p.date)).toEqual([1, 2, 3]);
  expect(compare(own, other)).toMatchObject({ newSongs: 1, newPlays: 1, newSyncs: 1, lostSongs: 0, lostPlays: 1 });
});

test("faute de place, les plus anciennes chansons perdent leurs paroles, jamais leur calage", () => {
  let stored = "";
  const setItem = (_: string, text: string) => {
    if (text.length > 900) throw new Error("plein");
    stored = text;
  };
  vi.stubGlobal("localStorage", { setItem });
  saveSongs(["a", "b", "c", "d", "e"].map((t) => song(t, { offset: 2, pasted: t === "e" })));
  const kept: Song[] = JSON.parse(stored);
  expect(kept.map((s) => s.offset)).toEqual([2, 2, 2, 2, 2]);
  expect(kept[0].lines).toHaveLength(2);
  expect(kept[3]).toMatchObject({ lines: [], print: [2, 10, 14] });
  expect(kept[4].lines).toHaveLength(2);
});

test("une ancienne sauvegarde voit ses records convertis, une nouvelle non", () => {
  const file = JSON.parse(toFile(saved([song("a", { best: 80 })], [])));
  expect(fromFile(JSON.stringify(file)).songs[0].best).toBe(80);
  expect(fromFile(JSON.stringify({ ...file, version: 1 })).songs[0].best).toBe(50);
});

test("oublie l'ancien choix des paroles du disque", () => {
  const file = JSON.parse(toFile(saved([song("a")])));
  file.songs[0].plain = true;
  expect(fromFile(JSON.stringify(file)).songs[0]).not.toHaveProperty("plain");
});
