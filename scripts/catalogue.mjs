// Construit public/catalogue.json : chansons de l'émission et nombre de passages.
// Données : wiki Fandom NOPLP (CC BY-SA), agrégées par github.com/MickaelFontes/noplp-stats.
import { mkdir, readFile, writeFile } from "node:fs/promises";

const SOURCE = "https://raw.githubusercontent.com/MickaelFontes/noplp-stats/main/data/db_songs.csv";
const RECENT_YEARS = 2;

const parseRow = (row) =>
  [...row.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replaceAll('""', '"') ?? m[2]);

// « titre|artiste » → [identifiant YouTube, durée en secondes, true si les paroles restent à caler]
const videos = JSON.parse(await readFile("data/videos.json", "utf8"));

// page du wiki → [décennie ou null, ...types]
const tags = JSON.parse(await readFile("data/tags.json", "utf8"));

const res = await fetch(SOURCE);
if (!res.ok) throw new Error(`Données indisponibles : ${res.status}`);
const [header, ...rows] = (await res.text()).trim().split(/\r?\n/).map(parseRow);
if (header.slice(0, 4).join() !== "name,singer,date,category") throw new Error(`Format inattendu : ${header}`);

const videoOf = (title, artist) => {
  const [video, duration, unsynced] = videos[`${title}|${artist}`] ?? [];
  return video && { video, duration, unsynced };
};

const updated = rows.reduce((max, [, , date]) => (date > max ? date : max), "");
const since = `${Number(updated.slice(0, 4)) - RECENT_YEARS}${updated.slice(4)}`;

const songs = new Map();
for (const [name, artist, date, category] of rows) {
  const key = `${name}|${artist}`;
  // Le wiki précise l'interprète entre parenthèses pour les titres homonymes.
  const title = name.replace(/\s*\([^)]*\)$/, "") || name;
  // Passages par liste : [depuis toujours, depuis 2 ans]. « Classique » : toutes les autres manches.
  const [decade, ...types] = tags[name] ?? [];
  const song = songs.get(key) ?? {
    title,
    artist,
    classic: [0, 0],
    same: [0, 0],
    decade: decade ?? undefined,
    types: types.length ? types : undefined,
    ...videoOf(title, artist),
  };
  if (name !== title) song.page = name;
  const count = category === "Même chanson" ? song.same : song.classic;
  count[0]++;
  if (date > since) count[1]++;
  songs.set(key, song);
}
if (![...songs.values()].some((s) => s.same[1])) throw new Error("Plus aucune « Même chanson »");
if (songs.size < 1000) throw new Error(`Seulement ${songs.size} chansons`);

await mkdir("public", { recursive: true });
await writeFile("public/catalogue.json", JSON.stringify({ updated, songs: [...songs.values()] }));
console.log(`${songs.size} chansons, jusqu'au ${updated}`);
