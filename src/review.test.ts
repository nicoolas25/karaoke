import { expect, test } from "vitest";
import { aimAt, locate } from "./aim";
import type { Entry } from "./entries";
import type { Play } from "./history";
import { dayOf, plan, schedule } from "./review";
import { rates, weak, weekly } from "./stats";

const DAY = 864e5;
const start = new Date(2026, 5, 1, 12).getTime();
const aim = { line: 3, from: 0, size: 3, hash: "abc" };
const play = (day: number, right: number, more: Partial<Play> = {}): Play => ({
  date: start + day * DAY,
  song: "La ronde|Les Chats",
  video: "abcdefghijk",
  right,
  total: 3,
  aim,
  ...more,
});
const wait = (plays: Play[], day: number) => {
  const [item] = schedule(plays, dayOf(start + day * DAY)).items;
  return [item.box, item.due - dayOf(start)];
};

test("un passage raté revient le lendemain, un passage su de plus en plus tard", () => {
  expect(wait([play(0, 1)], 0)).toEqual([0, 1]);
  expect(wait([play(0, 3)], 0)).toEqual([1, 3]);
  expect(wait([play(0, 1), play(1, 3)], 1)).toEqual([1, 4]);
  expect(wait([play(0, 1), play(1, 3), play(4, 3)], 4)).toEqual([2, 11]);
  // Trop tôt : le rendez-vous ne bouge pas, sauf si c'est raté.
  expect(wait([play(0, 3), play(1, 3)], 1)).toEqual([1, 3]);
  expect(wait([play(0, 3), play(1, 0)], 1)).toEqual([0, 2]);
  expect(wait([play(0, 1), play(1, 3, { hint: true })], 1)).toEqual([0, 2]);
});

test("une chanson entière fait revenir ses lignes ratées et avancer les autres", () => {
  const other = { line: 8, from: 0, size: 5, hash: "xyz" };
  const whole = play(1, 9, { total: 10, aim: undefined, whole: { from: 2, to: 11, missed: [other] } });
  const { items } = schedule([play(0, 1), whole], dayOf(start + DAY));
  expect(items.map((i) => [i.aim.hash, i.box])).toEqual([
    ["abc", 1],
    ["xyz", 0],
  ]);
});

const entry = (title: string, more: Partial<Entry> = {}): Entry => ({
  title,
  artist: "Les Chats",
  video: "abcdefghijk",
  classic: [5, 1],
  same: [0, 0],
  ...more,
});

test("la révision du jour respecte ses limites", () => {
  const plays = ["a", "b", "c"].map((hash, i) => play(0, i, { aim: { ...aim, hash } }));
  const songs = [
    entry("La ronde"),
    entry("Un"),
    entry("Deux", { classic: [9, 4] }),
    entry("Trois", { unsynced: true }),
  ];
  const today = (list: Play[], day: number) => plan(list, songs, { count: 2, fresh: 2 }, start + day * DAY);
  expect(today(plays, 0).due).toHaveLength(0);
  expect(today(plays, 0).fresh.map((s) => s.title)).toEqual(["Deux"]);
  expect(today(plays, 1).fresh.map((s) => s.title)).toEqual(["Deux", "Un"]);
  expect(today(plays, 1)).toMatchObject({ waiting: 3, reviewed: 0 });
  expect(today(plays, 1).due).toHaveLength(2);
  const one = [...plays, play(1, 3, { aim: { ...aim, hash: "a" } })];
  expect(today(one, 1).reviewed).toBe(1);
  expect(today(one, 1).due).toHaveLength(1);
});

test("un passage se retrouve même si les lignes ont bougé", () => {
  const lines = ["Le vent se lève", "Un berger compte ses moutons"].map((text, t) => ({ t, text }));
  const wanted = aimAt(1, 1, ["berger", "compte"]);
  expect(JSON.stringify(wanted)).not.toContain("berger");
  expect(locate(lines, wanted)).toMatchObject({ line: 1, from: 1, words: ["berger", "compte"] });
  expect(locate([{ t: 0, text: "La la" }, ...lines], wanted)).toMatchObject({ line: 2, from: 1 });
  expect(locate(lines.slice(0, 1), wanted)).toBeNull();
});

test("les statistiques repèrent les points faibles", () => {
  const songs = [entry("La ronde", { decade: 1980 }), entry("Un", { decade: 1990, types: ["rap"] })];
  const plays = Array.from({ length: 12 }, (_, i) =>
    play(i % 7, i % 2 ? 3 : i < 6 ? 0 : 3, { song: i % 2 ? "La ronde|Les Chats" : "Un|Les Chats" }),
  );
  const groups = rates(plays, songs);
  expect(groups[0].rows.map((r) => [r.name, r.won, r.total])).toEqual([
    ["Années 1990", 3, 6],
    ["Années 1980", 6, 6],
  ]);
  expect(weak(groups, 9 / 12).map((r) => r.name)).toEqual(["Années 1990", "Rap"]);
  // Le 1er juin 2026 est un lundi.
  const weeks = weekly(plays, start + 6 * DAY, 2);
  expect(weeks.map((w) => w.total)).toEqual([0, 12]);
  expect(weeks[1].name).toBe("1 juin");
});
