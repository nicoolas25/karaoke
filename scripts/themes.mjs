// Met à jour data/themes.json : « thème » → paires de pages, comme proposées dans l'émission depuis 2007,
// d'après les pages mensuelles du wiki Fandom NOPLP (CC BY-SA). À lancer après songs.mjs.
import { readFile, writeFile } from "node:fs/promises";
import { plain, resolver, rounds } from "./wiki.mjs";

const { songs } = JSON.parse(await readFile("data/songs.json", "utf8"));
const known = new Set(songs.map((s) => s.page));

const all = (await rounds("2007-12"))
  .filter((r) => /^\d+ (points|€)$/.test(r.label))
  .map(({ theme, links }) => ({
    links,
    name: plain(theme)
      .replace(/^\(+\s*/, "")
      .trim(),
  }))
  .filter(({ name }) => name && name !== "?");
const current = await resolver(all.flatMap((r) => r.links));
const resolve = (link) => [link, current(link)].find((page) => known.has(page));

// Regroupe les variantes d'écriture d'un même thème (casse, accents, ponctuation, article).
const keyOf = (name) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^(?:les|le|la|l|des|un|une) (?=.)/, "") || name;
const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
const groups = new Map();
let kept = 0;
for (const { name, links } of all) {
  const songsOf = [...new Set(links.map(resolve).filter(Boolean))];
  if (!songsOf.length) continue;
  kept++;
  const key = keyOf(name);
  const group = groups.get(key) ?? { names: new Map(), pairs: new Map() };
  groups.set(key, group);
  count(group.names, name);
  if (songsOf.length === 2) {
    const pair = [...songsOf].sort();
    group.pairs.set(JSON.stringify(pair), pair);
  }
}

const byCount = (map) => [...map].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
const themes = {};
for (const g of groups.values()) if (g.pairs.size) themes[byCount(g.names)[0][0]] = [...g.pairs.values()].sort();
const total = Object.keys(themes).length;
const old = JSON.parse(await readFile("data/themes.json", "utf8").catch(() => "{}"));
if (total < Object.keys(old).length * 0.9 || total < 4000)
  throw new Error(`Seulement ${total} thèmes : fichier conservé`);
const lines = Object.keys(themes)
  .sort()
  .map((name) => `${JSON.stringify(name)}: ${JSON.stringify(themes[name])}`);
await writeFile("data/themes.json", `{\n${lines.join(",\n")}\n}\n`);
console.log(`${total} thèmes, ${kept} manches lues`);
