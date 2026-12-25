// Construit public/catalogue.json à partir des fichiers de data/, sans rien télécharger.
import { mkdir, readFile, writeFile } from "node:fs/promises";

const read = async (name) => JSON.parse(await readFile(`data/${name}.json`, "utf8"));
const { imported, updated, last, songs } = await read("songs");
// « titre|artiste » → [identifiant YouTube, durée en secondes ou null, true si les paroles restent à caler]
const videos = await read("videos");
// « titre|artiste » → [vidéo, décalage, empreinte des paroles, identifiant LRCLIB] : calages faits à la main (scripts/calages.mjs)
const syncs = await read("calages");
// « titre|artiste » → [vidéo, écart en secondes entre sa durée et celle des paroles] (scripts/durees.mjs)
const gaps = await read("ecarts");
// « titre|artiste » → [mots, mots sans les répétitions, mots par minute]
const stats = await read("stats");
// page du wiki → [décennie ou null, ...types]
const tags = await read("tags");

// Le wiki oublie souvent l'étiquette « rap » : toutes les chansons de ces artistes, déjà classés rap une fois, la reçoivent.
// Les chanteurs invités sur un seul rap (Calogero, Angèle, Stromae, Vitaa…) n'y sont pas.
const RAPPERS = new Set(
  (
    "Alonzo,Bigflo,Black M,Doc Gynéco,Gaël Faye,Gims,Hatik,Jul,Lomepal,Maître Gims,MC Solaar,Ménélik,Niska," +
    "Oli,Orelsan,Roméo Elvis,Sexion d'Assaut,Soolking,Soprano"
  ).split(","),
);
const isRap = (artist) => artist.split(/\s*(?:,|&| feat\.? | et | x | avec )\s*/).some((name) => RAPPERS.has(name));

const catalogue = songs.map(({ page, artist, classic, same }) => {
  // Le wiki précise l'interprète entre parenthèses pour les titres homonymes.
  const title = page.replace(/\s*\([^)]*\)$/, "") || page;
  const key = `${title}|${artist}`;
  const [decade, ...types] = tags[page] ?? [];
  if (isRap(artist) && !types.includes("rap")) types.push("rap");
  const [video, duration, unsynced] = videos[key] ?? [];
  // Un calage ne vaut que pour sa vidéo : si elle a disparu et été remplacée, il est ignoré.
  const [synced, offset, print, track] = syncs[key] ?? [];
  const sync = video && synced === video ? { offset, print, track } : undefined;
  const exact = video && gaps[key]?.[0] === video && gaps[key][1] !== null && gaps[key][1] <= 1;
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
    unsynced: sync || exact ? undefined : unsynced,
    sync,
    exact: exact || undefined,
  };
});

// Thèmes de l'émission : seulement les paires jouables tout de suite, chaque chanson par son rang dans la liste.
const rank = new Map(songs.map(({ page }, i) => [page, i]));
const ready = (i) => catalogue[i]?.video && !catalogue[i].unsynced && catalogue[i].stats;
const themes = {};
for (const [name, pairs] of Object.entries(await read("themes"))) {
  const playable = pairs.map((pair) => pair.map((page) => rank.get(page))).filter((pair) => pair.every(ready));
  if (playable.length) themes[name] = playable;
}

await mkdir("public", { recursive: true });
await writeFile(
  "public/catalogue.json",
  JSON.stringify({ imported, updated, last: last?.replace(/\s*\([^)]*\)$/, ""), songs: catalogue }),
);
await writeFile("public/themes.json", JSON.stringify(themes));
console.log(`${catalogue.length} chansons et ${Object.keys(themes).length} thèmes, jusqu'au ${updated}`);
