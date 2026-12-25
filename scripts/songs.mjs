// Met à jour data/songs.json : chansons de l'émission et nombre de passages.
// Données : wiki Fandom NOPLP (CC BY-SA), agrégées par github.com/MickaelFontes/noplp-stats.
import { writeFile } from "node:fs/promises";

const SOURCE = "https://raw.githubusercontent.com/MickaelFontes/noplp-stats/main/data/db_songs.csv";
const RECENT_YEARS = 2;

const parseRow = (row) =>
  [...row.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replaceAll('""', '"') ?? m[2]);

let res;
for (let attempt = 1; !res?.ok && attempt <= 5; attempt++) {
  if (attempt > 1) await new Promise((done) => setTimeout(done, 3000 * attempt));
  res = await fetch(SOURCE, { signal: AbortSignal.timeout(30000) }).catch(() => null);
}
if (!res?.ok) throw new Error(`Données indisponibles : ${res?.status}`);
const [header, ...rows] = (await res.text()).trim().split(/\r?\n/).map(parseRow);
if (header.slice(0, 4).join() !== "name,singer,date,category") throw new Error(`Format inattendu : ${header}`);

const updated = rows.reduce((max, [, , date]) => (date > max ? date : max), "");
const since = `${Number(updated.slice(0, 4)) - RECENT_YEARS}${updated.slice(4)}`;

// Passages par liste : [depuis toujours, depuis 2 ans]. « Classique » : toutes les autres manches.
const songs = new Map();
for (const [page, artist, date, category] of rows) {
  const key = `${page}|${artist}`;
  const song = songs.get(key) ?? { page, artist, classic: [0, 0], same: [0, 0] };
  const count = category === "Même chanson" ? song.same : song.classic;
  count[0]++;
  if (date > since) count[1]++;
  songs.set(key, song);
}
if (![...songs.values()].some((s) => s.same[1])) throw new Error("Plus aucune « Même chanson »");
if (songs.size < 1000) throw new Error(`Seulement ${songs.size} chansons`);

const lines = [...songs.values()].map((s) => JSON.stringify(s));
await writeFile("data/songs.json", `{ "updated": "${updated}", "songs": [\n${lines.join(",\n")}\n] }\n`);
console.log(`${songs.size} chansons, jusqu'au ${updated}`);
