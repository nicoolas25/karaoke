// Met à jour data/songs.json : chansons de l'émission et nombre de passages, d'après le wiki Fandom NOPLP (CC BY-SA).
// Le passé (jusqu'au 6 mai 2026) vient de data/passages-anterieurs.json, qui ne change plus : page → [artiste, classique, même chanson].
import { readFile, writeFile } from "node:fs/promises";
import { read, resolver, rounds } from "./wiki.mjs";

const json = async (name) => JSON.parse(await readFile(`data/${name}.json`, "utf8"));
const { until, songs: past } = await json("passages-anterieurs");
const old = (await json("songs")).songs;

const twoYearsBefore = (date) => `${Number(date.slice(0, 4)) - 2}${date.slice(4)}`;
const today = new Date().toISOString().slice(0, 10);
const start = [twoYearsBefore(today), until].sort()[0].slice(0, 7);
const all = (await rounds(start)).filter((r) => r.date.length === 10);
const updated = all.reduce((max, { date }) => (date > max ? date : max), "");
const since = twoYearsBefore(updated);

// Une page renommée sur le wiki garde son passé et son artiste.
const artists = { ...Object.fromEntries(Object.entries(past).map(([page, [artist]]) => [page, artist])) };
for (const { page, artist } of old) artists[page] = artist;
const resolve = await resolver([...Object.keys(artists), ...all.flatMap((r) => r.links)]);
const songs = new Map();
const song = (page) =>
  songs.get(page) ?? songs.set(page, { page, artist: "", classic: [0, 0], same: [0, 0] }).get(page);
for (const [page, artist] of Object.entries(artists)) song(resolve(page) ?? page).artist ||= artist;
const inPast = new Set();
for (const [page, [, classic, same]] of Object.entries(past)) {
  const target = song(resolve(page) ?? page);
  inPast.add(target.page);
  target.classic[0] += classic;
  target.same[0] += same;
}

// Passages par liste : [depuis toujours, depuis 2 ans]. « Classique » : toutes les autres manches.
const missing = new Set();
for (const { date, label, links } of all)
  for (const link of links) {
    const page = resolve(link);
    if (!page) {
      missing.add(link);
      continue;
    }
    const count = label === "Même chanson" ? song(page).same : song(page).classic;
    if (date > until || !inPast.has(page)) count[0]++;
    if (date > since) count[1]++;
  }

// L'artiste des nouvelles chansons est dans l'introduction de leur page.
const unknown = [...songs.values()].filter((s) => !s.artist);
const intros = await read(
  unknown.map((s) => s.page),
  true,
);
for (const s of unknown) {
  const line = intros[s.page]?.replace(/<[^>]+>|'{2,}/g, "").match(/Interprètes?\s*:[^\S\n]*([^\n]*)/i)?.[1] ?? "";
  s.artist = line.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").trim();
  if (!s.artist) songs.delete(s.page);
}

const list = [...songs.values()]
  .filter((s) => s.classic[0] + s.same[0])
  .sort((a, b) => a.page.localeCompare(b.page, "fr"));
// Dernière chanson chantée, pour repérer sur le site une liste qui n'avance plus.
const last = all
  .filter((r) => r.date === updated)
  .flatMap((r) => r.links.map(resolve))
  .findLast((page) => songs.has(page));

// Garde-fous : si le wiki change encore de format, rien n'est écrit et les données précédentes restent.
const recent = all.filter((r) => r.date > new Date(Date.parse(today) - 60 * 864e5).toISOString().slice(0, 10));
if (recent.length < 50) throw new Error(`Seulement ${recent.length} manches en 60 jours : format du wiki changé ?`);
if (!recent.some((r) => r.label === "Même chanson")) throw new Error("Plus aucune « Même chanson »");
if (list.length < old.length * 0.98) throw new Error(`Seulement ${list.length} chansons`);

await writeFile(
  "data/songs.json",
  `{ "imported": "${today}", "updated": "${updated}", "last": ${JSON.stringify(last)}, "songs": [\n${list.map((s) => JSON.stringify(s)).join(",\n")}\n] }\n`,
);
console.log(
  `${list.length} chansons, jusqu'au ${updated} ; nouvelles : ${unknown.length} ; pages introuvables : ${[...missing].join(", ") || "aucune"}`,
);
