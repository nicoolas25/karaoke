// node scripts/calages.mjs sauvegarde.json : ajoute au site les calages et les vidéos choisies d'une sauvegarde exportée.
// Rien d'autre n'en est repris : ni scores, ni parties, ni réglages.
import { readFile, writeFile } from "node:fs/promises";

const read = async (path) => JSON.parse(await readFile(path, "utf8"));
const backup = await read(process.argv[2]);
if (backup.app !== "a-vous-de-chanter") throw new Error("Ce fichier n'est pas une sauvegarde de l'application.");
const { songs } = await read("data/songs.json");
const videos = await read("data/videos.json");
// « titre|artiste » → [vidéo, décalage en secondes, empreinte des paroles, identifiant LRCLIB s'il est connu]
const syncs = await read("data/calages.json").catch(() => ({}));

const keys = new Set(songs.map((s) => `${s.page.replace(/\s*\([^)]*\)$/, "") || s.page}|${s.artist}`));
const kept = [];
const skipped = [];
for (const { title, artist, videoId, offset, print, track, pasted, saved } of backup.songs) {
  const key = `${title}|${artist}`;
  const [video, , unsynced] = videos[key] ?? [];
  // Rien à reprendre : même vidéo, calée d'office, et personne ne l'a vérifié.
  if (video === videoId && !unsynced && !saved && !offset && !syncs[key]) continue;
  const valid = /^[\w-]{11}$/.test(videoId) && Number.isFinite(offset) && print?.length === 3 && !pasted;
  if (!keys.has(key) || !valid) {
    skipped.push(key);
    continue;
  }
  if (video !== videoId) videos[key] = [videoId, null, true];
  syncs[key] = [videoId, Math.round(offset * 100) / 100, print, ...(track ? [track] : [])];
  kept.push(key);
}

const save = (path, data) => {
  const lines = Object.keys(data)
    .sort()
    .map((key) => `${JSON.stringify(key)}: ${JSON.stringify(data[key])}`);
  return writeFile(path, `{\n${lines.join(",\n")}\n}\n`);
};
await save("data/calages.json", syncs);
await save("data/videos.json", videos);
console.log(`${kept.length} calages ajoutés :`, kept);
console.log(`${skipped.length} laissés de côté (hors de la liste, ou paroles collées à la main) :`, skipped);
