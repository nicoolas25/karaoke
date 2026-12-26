// Complète data/ecarts.json : « titre|artiste » → [vidéo, écart en secondes entre sa durée et celle des paroles que l'application choisira].
// Un écart nul ou presque annonce un calage probablement bon. Usage : node scripts/durees.mjs [nombre de chansons à traiter]
import { readFile, writeFile } from "node:fs/promises";
import { byDuration, doubtful, findKnown } from "../src/lyrics.ts";

const FILE = "data/ecarts.json";
const LIMIT = Number(process.argv[2] ?? 600);

const gaps = JSON.parse(await readFile(FILE, "utf8").catch(() => "{}"));
const { songs } = JSON.parse(await readFile("public/catalogue.json", "utf8"));
const keyOf = (s) => `${s.title}|${s.artist}`;
// Les nouvelles vidéos, et celles restées sans paroles de même durée : LRCLIB en reçoit chaque semaine.
const settled = ([video, gap] = [], s) => video === s.video && gap !== null && gap <= 1;
const queue = songs.filter((s) => s.video && s.duration && !settled(gaps[keyOf(s)], s)).slice(0, LIMIT);
const size = queue.length;

const save = () => {
  const lines = Object.keys(gaps)
    .sort()
    .map((key) => `${JSON.stringify(key)}: ${JSON.stringify(gaps[key])}`);
  return writeFile(FILE, `{\n${lines.join(",\n")}\n}\n`);
};

let done = 0;
let failures = 0;
// Dix pannes de suite : LRCLIB ne répond plus.
let streak = 0;
const work = async () => {
  for (let song; streak < 10 && (song = queue.shift());) {
    let found;
    for (let attempt = 1; !found && attempt <= 3; attempt++) {
      found = await findKnown(song).catch(() => undefined);
      if (!found) await new Promise((done) => setTimeout(done, 1500 * attempt));
    }
    streak = found ? 0 : streak + 1;
    if (!found) failures++;
    if (!found) continue;
    const track = byDuration(found.tracks, song.duration)[0];
    gaps[keyOf(song)] = [
      song.video,
      // Minutage douteux : même durée ou pas, le calage n'est pas probable.
      track?.duration && !doubtful(found.tracks).has(track)
        ? Math.round(Math.abs(track.duration - song.duration) * 10) / 10
        : null,
    ];
    if (++done % 100 === 0) await save();
  }
};
await Promise.all(Array.from({ length: 4 }, work));
await save();
console.log(`${size} chansons cherchées, ${done} comparées, ${failures} pannes`);
