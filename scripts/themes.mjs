// Met à jour data/themes.json : « thème » → paires de pages, comme proposées dans l'émission depuis 2007,
// d'après les pages mensuelles du wiki Fandom NOPLP (CC BY-SA). Ne lit aucune page de paroles.
import { readFile, writeFile } from "node:fs/promises";

const API = "https://n-oubliez-pas-les-paroles.fandom.com/fr/api.php";
const MONTHS = "Janvier Février Mars Avril Mai Juin Juillet Août Septembre Octobre Novembre Décembre".split(" ");

const { songs } = JSON.parse(await readFile("data/songs.json", "utf8"));
const known = new Set(songs.map((s) => s.page));

async function api(params) {
  const results = [];
  let next = {};
  do {
    const query = new URLSearchParams({ action: "query", format: "json", formatversion: 2, ...params, ...next });
    const res = await fetch(`${API}?${query}`, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`Wiki indisponible : ${res.status}`);
    const data = await res.json();
    results.push(data.query ?? {});
    next = data.continue;
    await new Promise((done) => setTimeout(done, 1000));
  } while (next);
  return results;
}
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

// 1. Les pages mensuelles, depuis décembre 2007.
const months = [];
for (let y = 2007, m = 11; new Date(y, m) <= new Date(); m === 11 ? (y++, (m = 0)) : m++)
  months.push(`${MONTHS[m]} ${y}`);
const pages = {};
for (const titles of chunks(months, 20))
  for (const part of await api({ prop: "revisions", rvprop: "content", rvslots: "main", titles: titles.join("|") }))
    for (const page of part.pages ?? []) if (page.revisions) pages[page.title] = page.revisions[0].slots.main.content;

// 2. Chaque ligne « 50 points (Thème) : [[Chanson A]] / [[Chanson B]] »
// et, depuis mai 2026, chaque modèle « |thème_50= Thème |50_chanson1= A |50_chanson2= B ».
const plain = (text) =>
  text
    .replace(/\{\{décennie\|(?:les )?(?:années )?(\d+)[^}]*\}\}/gi, "Années $1")
    .replace(/\{\{[^|}]+\|([^|}]+)[^}]*\}\}/g, "$1")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[https?:\S+ ([^\]]*)\]/g, "$1")
    .replace(/\[\[:?(?:Catégorie:)?(?:[^|\]]*\|)?/g, "")
    .replace(/<[^>]+>|'{2,}/g, "")
    .replace(/^\s*Thème [A-F] ?: ?/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:les )?années (?:19(?=\d0))?(\d+)$/i, "Années $1");
const rounds = [];
const save = (theme, links) => {
  const name = plain(theme)
    .replace(/^\(+\s*/, "")
    .trim();
  if (name && name !== "?" && links.length) rounds.push({ name, links });
};
for (const month of months) {
  let themeOf = {};
  let first = null;
  for (const line of (pages[month] ?? "").split("\n")) {
    if (/^\{\{émission/i.test(line)) themeOf = {};
    const field = line.match(/^\s*\|\s*(?:thème_(\d+)|(\d+)_chanson([12]))\s*=\s*(.*?)\s*$/i);
    if (field) {
      const [, points, songPoints, rank, text] = field;
      if (points) themeOf[points] = text;
      else if (rank === "1") first = plain(text);
      else
        save(
          themeOf[songPoints] ?? "",
          [first, plain(text)].filter((t) => t && !/^(xxx|\?)$/.test(t)),
        );
      continue;
    }
    const round = line.match(/^[*'\s]*(?:<[^>]+>)*([\d ]+?)\s*(points?|€)(.*)$/);
    if (!round) continue;
    // Le thème va de la première parenthèse à celle qui précède « : » et la première chanson.
    const theme = round[3].match(/\((.*?)\)(?:<[^>]+>|['\s\])])*:(.*)$/);
    if (!theme) continue;
    const links = [...theme[2].matchAll(/\[\[(?!:)([^\]|#]+)[^\]]*\]\]/g)].map((l) => l[1].replace(/_/g, " ").trim());
    save(theme[1], links);
  }
}

// 3. Les liens vers une ancienne adresse de page : le wiki donne la nouvelle.
const upper = (page) => page[0].toUpperCase() + page.slice(1);
const unknown = [...new Set(rounds.flatMap((r) => r.links.map(upper)))].filter((page) => !known.has(page));
const moved = {};
for (const titles of chunks(unknown, 50))
  for (const part of await api({ titles: titles.join("|"), redirects: 1 }))
    for (const { from, to } of [...(part.normalized ?? []), ...(part.redirects ?? [])]) moved[from] = to;
const resolve = (link) => {
  let page = upper(link);
  for (let i = 0; i < 3 && !known.has(page) && moved[page]; i++) page = moved[page];
  return known.has(page) ? page : null;
};

// 4. Regroupe les variantes d'écriture d'un même thème (casse, accents, ponctuation, article).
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
for (const { name, links } of rounds) {
  const found = links.map(resolve);
  const songsOf = [...new Set(found.filter(Boolean))];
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
