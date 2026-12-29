import { expect, test } from "vitest";
import { FILTERS, fromUrl, SETTINGS, toUrl, type Target } from "./url";

const song = { title: "La ronde & moi", artist: "Les Chats", duration: 200 };
const pages: Target[] = [
  { view: "list", filters: FILTERS },
  {
    view: "list",
    filters: { list: "same", period: 1, query: "été 80", decade: 1980, type: "rap", level: "facile", sort: "rapides" },
  },
  { view: "find", song },
  { view: "rules", topic: "coupure", id: "abcdefghij-" },
  { view: "rules", topic: "revision", id: undefined },
  { view: "key" },
  { view: "review" },
  { view: "stats" },
  { view: "backup" },
  { view: "more" },
  { view: "display" },
  { view: "match", singing: false },
  { view: "match", singing: true },
  {
    view: "song",
    id: "abcdefghij_",
    wanted: song,
    origin: -1,
    step: "play",
    settings: { ...SETTINGS, size: 4, short: true },
    aim: { line: 12, from: 0, size: 4, hash: "1x9k" },
  },
  { view: "song", id: "abcdefghij-", wanted: song, origin: -1, step: undefined, settings: SETTINGS },
  {
    view: "song",
    id: "abcdefghij_",
    wanted: song,
    origin: -1,
    step: "play",
    settings: { mode: "final", size: 8, moment: "Début", passage: "refrain", short: true },
  },
];

test("une adresse redonne l'écran dont elle vient", () => {
  for (const page of pages) expect(fromUrl(toUrl(page))).toEqual(page);
});

test("une adresse non valable ouvre l'accueil ou les réglages par défaut", () => {
  expect(fromUrl("?chanson=<b>")).toEqual({ view: "home" });
  expect(fromUrl("?liste=classique&decennie=1985&type=x")).toEqual({ view: "list", filters: FILTERS });
  expect(fromUrl("?liste=x")).toEqual({ view: "home" });
  expect(fromUrl("?chanson=abcdefghijk&mots=99&moment=x")).toMatchObject({ settings: SETTINGS });
});
