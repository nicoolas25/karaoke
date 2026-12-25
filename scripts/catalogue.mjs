// Construit public/catalogue.json à partir des fichiers de data/, sans rien télécharger.
import { mkdir, readFile, writeFile } from "node:fs/promises";

const read = async (name) => JSON.parse(await readFile(`data/${name}.json`, "utf8"));
const { updated, songs } = await read("songs");
// « titre|artiste » → [identifiant YouTube, durée en secondes ou null, true si les paroles restent à caler]
const videos = await read("videos");
// « titre|artiste » → [mots, mots sans les répétitions, mots par minute]
const stats = await read("stats");
// page du wiki → [décennie ou null, ...types]
const tags = await read("tags");

const catalogue = songs.map(({ page, artist, classic, same }) => {
  // Le wiki précise l'interprète entre parenthèses pour les titres homonymes.
  const title = page.replace(/\s*\([^)]*\)$/, "") || page;
  const key = `${title}|${artist}`;
  const [decade, ...types] = tags[page] ?? [];
  const [video, duration, unsynced] = videos[key] ?? [];
  return {
    title,
    artist,
    classic,
    same,
    page: page === title ? undefined : page,
    decade: decade ?? undefined,
    types: types.length ? types : undefined,
    stats: stats[key],
    video,
    duration: duration ?? undefined,
    unsynced,
  };
});

await mkdir("public", { recursive: true });
await writeFile("public/catalogue.json", JSON.stringify({ updated, songs: catalogue }));
console.log(`${catalogue.length} chansons, jusqu'au ${updated}`);
