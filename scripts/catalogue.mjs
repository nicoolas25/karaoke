// Construit public/catalogue.json : chansons de l'émission et nombre de passages.
// Données : wiki Fandom NOPLP (CC BY-SA), agrégées par github.com/MickaelFontes/noplp-stats.
import { mkdir, readFile, writeFile } from "node:fs/promises";

const SOURCE = "https://raw.githubusercontent.com/MickaelFontes/noplp-stats/main/data/db_songs.csv";
const RECENT_YEARS = 2;

const parseRow = (row) =>
  [...row.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replaceAll('""', '"') ?? m[2]);

// « titre|artiste » → [identifiant YouTube, durée en secondes]
const videos = JSON.parse(await readFile("data/videos.json", "utf8"));

const res = await fetch(SOURCE);
if (!res.ok) throw new Error(`Données indisponibles : ${res.status}`);
const [header, ...rows] = (await res.text()).trim().split(/\r?\n/).map(parseRow);
if (header.slice(0, 3).join() !== "name,singer,date") throw new Error(`Format inattendu : ${header}`);

const videoOf = (title, artist) => {
  const [video, duration] = videos[`${title}|${artist}`] ?? [];
  return video && { video, duration };
};

const updated = rows.reduce((max, [, , date]) => (date > max ? date : max), "");
const since = `${Number(updated.slice(0, 4)) - RECENT_YEARS}${updated.slice(4)}`;

const songs = new Map();
for (const [name, artist, date] of rows) {
  const key = `${name}|${artist}`;
  // Le wiki précise l'interprète entre parenthèses pour les titres homonymes.
  const title = name.replace(/\s*\([^)]*\)$/, "") || name;
  const song = songs.get(key) ?? { title, artist, total: 0, recent: 0, ...videoOf(title, artist) };
  song.total++;
  if (date > since) song.recent++;
  songs.set(key, song);
}
if (songs.size < 1000) throw new Error(`Seulement ${songs.size} chansons`);

await mkdir("public", { recursive: true });
await writeFile("public/catalogue.json", JSON.stringify({ updated, songs: [...songs.values()] }));
console.log(`${songs.size} chansons, jusqu'au ${updated}`);
