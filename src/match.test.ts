import { expect, test } from "vitest";
import type { Entry, Themes } from "./entries";
import {
  chooseSong,
  endLevel,
  endSame,
  endTurn,
  finalAims,
  INTRO,
  markSeen,
  openLine,
  newMatch,
  openTheme,
  phaseOf,
  playerOf,
  pointsOf,
  ranking,
  readResults,
  startOrder,
  stopFinal,
  swapSong,
  themeGap,
  toBeat,
  toResult,
  totals,
  winners,
  type Match,
} from "./match";
import { LEVELS } from "./points";
import { RULES } from "./rules";
import { locate } from "./aim";

const words = "vent colline berger mouton rivière chapeau renard chêne voisin horloge nuage bateau".split(" ");
const entries: Entry[] = Array.from({ length: 120 }, (_, i) => ({
  title: `${words[i % 12]} ${i}`,
  artist: `Artiste ${i % 30}`,
  video: "abcdefghijk",
  classic: [i, 1],
  same: [i % 3, 0],
  decade: 1960 + 10 * (i % 6),
  stats: [200, 150, 100],
}));
const key = (i: number) => `${entries[i].title}|${entries[i].artist}`;
const themes: Themes = [
  [
    "Années 80",
    [
      [key(1), key(2)],
      [key(3), key(4)],
      [key(5), key(6)],
      [key(7), key(8)],
    ],
  ],
  ...Array.from({ length: 50 }, (_, i): Themes[number] => [`Thème ${i}`, [[key(20 + 2 * i), key(21 + 2 * i)]]]),
];
// Suite fixe : les tirages du test ne changent pas d'une fois à l'autre.
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const start = (players: string[], more = {}, seed = 7) =>
  newMatch(entries, { players, songsEach: 2, known: false, final: true, themes, ...more }, [], seeded(seed));
const sing = (m: Match, cell: number, won: boolean) =>
  endTurn(chooseSong(openTheme(m, cell), m.boards[0][cell].songs[0]), won);

test("à deux, un seul tableau de cinq thèmes ; au-delà, un par joueur", () => {
  const two = start(["Ana", "Bob"]);
  expect(two.boards).toHaveLength(1);
  expect(two.boards[0].map((c) => c.points)).toEqual([50, 40, 30, 20, 10]);
  const four = start(["Ana", "Bob", "Cléo", "Dan"]);
  expect(four.boards).toHaveLength(4);
  const songs = four.boards.flat().flatMap((c) => c.songs);
  expect(new Set([...songs, four.same.song, ...four.final!.songs]).size).toBe(43);
  for (const board of four.boards) expect(new Set(board.map((c) => c.theme)).size).toBe(5);
});

test("les thèmes et leurs paires sont ceux de l'émission, dont une décennie", () => {
  const board = start(["Ana", "Bob"]).boards[0];
  expect(board.filter((c) => c.theme === "Années 80")).toHaveLength(1);
  for (const { theme, songs } of board) {
    const pairs = themes.find(([name]) => name === theme)![1];
    expect(pairs.some((pair) => pair.every((s) => songs.includes(s)))).toBe(true);
  }
});

test("un match entier, jusqu'à la finale", () => {
  let m = start(["Ana", "Bob"]);
  m = sing(m, 0, true);
  expect(playerOf(m)).toBe(1);
  m = sing(m, 1, false);
  m = sing(m, 2, false);
  m = sing(m, 3, true);
  expect(pointsOf(m)).toEqual([50, 20]);
  expect(phaseOf(m)).toBe("same");
  // La mieux placée chante d'abord.
  expect(playerOf(m)).toBe(0);
  m = endSame({ ...m, same: { ...m.same, total: 60 } }, 0, 12);
  expect(playerOf(m)).toBe(1);
  expect(toBeat(m, 1)).toBe(43);
  m = endSame(m, 1, 42);
  expect(totals(m)).toEqual([62, 62]);
  expect(winners(m)).toEqual([0, 1]);
  expect(phaseOf(m)).toBe("over");
  m = { ...m, final: { ...m.final!, song: m.final!.songs[0], player: 0 } };
  m = endLevel(endLevel(m, true, true), true, false);
  expect(m.final).toMatchObject({ level: 2, hint: true });
  expect(phaseOf(m)).toBe("final");
  expect(stopFinal(m).final!.gain).toBe(2000);
  expect(endLevel(m, false, false).final!.gain).toBe(0);
  const result = toResult(stopFinal(m));
  expect(result).toMatchObject({ winners: [0, 1], scores: [50, 20], words: [12, 42], final: { gain: 2000 } });
  expect(readResults(JSON.parse(JSON.stringify([result, null, { players: ["x"] }])))).toEqual([result]);
  expect(ranking([result])[0]).toMatchObject({ name: "Ana", wins: 1, songs: 2, right: 1, gain: 2000 });
  expect(startOrder(["Bob", "Zoé", "Ana"], [result])[0]).toBe("Ana");
});

test("un score hors d'atteinte évite de chanter pour rien", () => {
  let m = start(["Ana", "Bob"]);
  for (const [cell, won] of [
    [0, true],
    [4, false],
    [1, true],
    [3, false],
  ] as const)
    m = sing(m, cell, won);
  m = endSame({ ...m, same: { ...m.same, total: 60 } }, 0, 5);
  expect(m.same.scores).toEqual([5, 0]);
  expect(winners(m)).toEqual([0]);
});

test("un thème ouvert ne se change plus", () => {
  const m = openTheme(start(["Ana", "Bob"]), 1);
  expect(openTheme(m, 3).opened).toBe(1);
  const chosen = chooseSong(m, m.boards[0][1].songs[0]);
  expect(chosen.pending).toEqual({ cell: 1, song: m.boards[0][1].songs[0] });
  expect(endTurn(chosen, true).opened).toBeUndefined();
});

test("une chanson injouable laisse la place à l'autre du thème, puis à une autre", () => {
  const m = openTheme(start(["Ana", "Bob"]), 1);
  const [a, b] = m.boards[0][1].songs;
  const once = swapSong(chooseSong(m, b), entries, b, seeded(3));
  expect(once.pending).toEqual({ cell: 1, song: a });
  const twice = swapSong(once, entries, a, seeded(3));
  expect([a, b]).not.toContain(twice.pending!.song);
  expect(twice.pending!.song).toBe(twice.boards[0][1].songs[0]);
});

test("les mots manquants suivent les paliers", () => {
  const lines = Array.from({ length: 50 }, (_, i) => ({
    t: i * 4,
    text: Array.from({ length: 5 + (i % 5) }, (_, k) => `${words[(i + k) % 12]}${i}${"abcdefghi"[k]}`).join(" "),
  }));
  for (const { points, words: range } of LEVELS) {
    const gap = themeGap(lines, points, [], RULES, 0, seeded(points))!;
    expect(gap.words.length).toBeGreaterThanOrEqual(range[0]);
    expect(gap.words.length).toBeLessThanOrEqual(range[1]);
  }
  const aims = finalAims(lines, RULES, 0, [], seeded(5));
  expect(aims).toHaveLength(5);
  const places = aims.map((a) => locate(lines, a)!);
  places.slice(1).forEach((p, i) => expect(p.line).toBeGreaterThan(places[i].last));
  expect(aims[4].size).toBeGreaterThanOrEqual(13);
  expect(places[4].line).toBeGreaterThan(30);
});

test("après un calage, rien ne tombe dans les lignes entendues", () => {
  const lines = Array.from({ length: 40 }, (_, i) => ({
    t: 4 * i,
    text: `${words[i % 12]} un${i} deux${i} trois${i}`,
  }));
  const m = start(["Ana", "Bob"]);
  expect(openLine(m, "x", lines)).toBe(INTRO);
  const heard = markSeen(m, "x", 9);
  expect(openLine(heard, "x", lines)).toBe(9);
  expect(openLine(heard, "autre", lines)).toBe(INTRO);
  for (let i = 0; i < 30; i++) {
    expect(themeGap(lines, 30, [], RULES, 9, seeded(i))!.line).toBeGreaterThanOrEqual(9);
    // Plus de place après : une autre coupure, avant.
    const early = themeGap(lines, 30, [], RULES, 40, seeded(i))!;
    expect(early.line).toBeGreaterThanOrEqual(INTRO);
    expect(early.line + early.spans - 1).not.toBe(39);
  }
  const aims = finalAims(lines, RULES, 9, [], seeded(2));
  expect(locate(lines, aims[0])!.line).toBeGreaterThanOrEqual(9);
  const redrawn = finalAims(lines, RULES, 20, aims.slice(0, 1), seeded(3));
  expect(redrawn[0]).toEqual(aims[0]);
  expect(locate(lines, redrawn[1])!.line).toBeGreaterThanOrEqual(20);
  // La même chanson : là où l'émission coupe, sauf si la suite a déjà été entendue.
  expect(openLine(m, "x", lines, 2)).toBe(2);
  expect(openLine(heard, "x", lines, 2)).toBe(9);
});
