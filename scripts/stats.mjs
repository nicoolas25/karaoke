// Complète data/stats.json : « titre|artiste » → [mots, mots sans les répétitions, mots par minute], pour estimer la difficulté.
// Seuls ces nombres sont gardés, jamais les paroles. Usage : node scripts/stats.mjs [nombre de chansons à traiter]
import { readFile, writeFile } from "node:fs/promises";
import { measure } from "../src/difficulty.ts";

const FILE = "data/stats.json";
const LIMIT = Number(process.argv[2] ?? 200);

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const plain = (s) =>
  s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");

async function search(query) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`, {
      signal: AbortSignal.timeout(15000),
    }).catch(() => null);
    if (res?.ok) return (await res.json()).filter((t) => t.syncedLyrics);
    if (attempt === 4) throw new Error(`LRCLIB ne répond pas : ${res?.status}`);
    await wait(1500 * attempt);
  }
}

/** Paroles de la chanson, dans la version dont la durée est la plus proche de la vidéo, sinon la plus courante. */
async function findTrack({ title, artist, duration }) {
  const lead = artist.split(/ feat\.? | & | et |, /i)[0];
  const short = title.replace(/\([^)]*\)/g, " ").trim() || title;
  for (const query of [`${lead} ${short}`, short]) {
    const tracks = (await search(query)).filter(
      (t) =>
        plain(t.trackName).includes(plain(short)) && (query !== short || plain(t.artistName).includes(plain(lead))),
    );
    if (!tracks.length) continue;
    const lengths = tracks.map((t) => t.duration).sort((a, b) => a - b);
    const target = duration ?? lengths[lengths.length >> 1];
    return tracks.sort((a, b) => Math.abs(a.duration - target) - Math.abs(b.duration - target))[0];
  }
}

/** Lignes horodatées. */
const parse = (lrc) =>
  lrc
    .split("\n")
    .flatMap((raw) => {
      const text = raw.replace(/\[[^\]]*\]|<[^>]*>/g, "").trim();
      return [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)].map((m) => ({ t: m[1] * 60 + Number(m[2]), text }));
    })
    .sort((a, b) => a.t - b.t);

const stats = JSON.parse(await readFile(FILE, "utf8").catch(() => "{}"));
const { songs } = JSON.parse(await readFile("public/catalogue.json", "utf8"));
const keyOf = (s) => `${s.title}|${s.artist}`;
const recent = (s) => s.classic[1] + s.same[1];
const queue = songs
  .filter((s) => !stats[keyOf(s)])
  .sort((a, b) => recent(b) - recent(a))
  .slice(0, LIMIT);
const size = queue.length;
let added = 0;

const save = () => {
  const lines = Object.keys(stats)
    .sort()
    .map((key) => `${JSON.stringify(key)}: ${JSON.stringify(stats[key])}`);
  return writeFile(FILE, `{\n${lines.join(",\n")}\n}\n`);
};

let failures = 0;
const work = async () => {
  for (let song; failures < 10 && (song = queue.shift());) {
    const track = await findTrack(song).catch(() => void failures++);
    const found = track && measure(parse(track.syncedLyrics));
    if (!found) continue;
    stats[keyOf(song)] = found;
    if (++added % 200 === 0) await save();
  }
};
await Promise.all(Array.from({ length: 4 }, work));
await save();
console.log(`${size} chansons cherchées, ${added} mesurées, ${failures} pannes, ${Object.keys(stats).length} au total`);
