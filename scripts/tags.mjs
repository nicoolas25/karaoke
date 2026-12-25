// Met à jour data/tags.json : « page du wiki » → [décennie ou null, ...types], d'après les catégories du wiki Fandom NOPLP (CC BY-SA).
import { readFile, writeFile } from "node:fs/promises";

const API = "https://n-oubliez-pas-les-paroles.fandom.com/fr/api.php";
const DECADES = [1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
const TYPES = {
  rap: ["Rap"],
  rock: ["Rock", "Pop-rock"],
  comedie: ["Les comédies musicales"],
  ecran: ["Bande originale", "Générique TV", "Dessin animé"],
  eurovision: ["Eurovision"],
  duo: ["Les duos", "Les trios"],
  groupe: ["Les groupes"],
  reprise: ["Les reprises", "Réinterprétation", "Version française"],
};

async function pagesIn(category) {
  const pages = [];
  let next = {};
  do {
    const query = { action: "query", list: "categorymembers", cmtitle: `Catégorie:${category}`, cmnamespace: 0 };
    const res = await fetch(`${API}?${new URLSearchParams({ ...query, cmlimit: 500, format: "json", ...next })}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Wiki indisponible : ${res.status}`);
    const data = await res.json();
    pages.push(...data.query.categorymembers.map((p) => p.title));
    next = data.continue;
    await new Promise((done) => setTimeout(done, 500));
  } while (next);
  return pages;
}

const tags = {};
for (const decade of DECADES)
  // Une chanson reprise garde sa première décennie.
  for (const page of await pagesIn(`Chanson des années ${decade}`)) tags[page] ??= [decade];
for (const [type, categories] of Object.entries(TYPES))
  for (const category of categories)
    for (const page of await pagesIn(category)) {
      tags[page] ??= [null];
      if (!tags[page].includes(type)) tags[page].push(type);
    }

const old = JSON.parse(await readFile("data/tags.json", "utf8").catch(() => "{}"));
const count = Object.keys(tags).length;
if (count < Object.keys(old).length * 0.9) throw new Error(`Seulement ${count} pages : fichier conservé`);
const lines = Object.keys(tags)
  .sort()
  .map((page) => `${JSON.stringify(page)}: ${JSON.stringify(tags[page])}`);
await writeFile("data/tags.json", `{\n${lines.join(",\n")}\n}\n`);
console.log(`${count} pages`);
