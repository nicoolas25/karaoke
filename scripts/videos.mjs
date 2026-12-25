// Met à jour data/videos.json : « titre|artiste » → [identifiant YouTube, durée en secondes ou null, true si les paroles restent à caler].
// Retire les vidéos disparues, puis cherche les manquantes parmi les liens du wiki Fandom NOPLP.
// Demande public/catalogue.json et playwright-core. Usage : node scripts/videos.mjs [nombre de chansons à traiter]
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const WIKI = "https://n-oubliez-pas-les-paroles.fandom.com/fr/api.php";
const SITE = "https://nicoolas25.github.io/karaoke/";
const FILE = "data/videos.json";
const LIMIT = Number(process.argv[2] ?? 200);
/** Écart accepté, en secondes, entre la vidéo et les paroles synchronisées. */
const MAX_GAP = 4;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const plain = (s) =>
  s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Applique `run` à chaque élément, `size` à la fois. */
async function each(items, size, run) {
  const queue = [...items.entries()];
  const results = [];
  const work = async () => {
    for (let next; (next = queue.shift());) results[next[0]] = await run(next[1]);
  };
  await Promise.all(Array.from({ length: size }, work));
  return results;
}

async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (res?.ok) return res.json();
    if (attempt === 4) throw new Error(`${new URL(url).host} ne répond pas : ${res?.status}`);
    await wait(1000 * attempt);
  }
}

/** Titre et chaîne d'une vidéo ; null si elle a disparu ou n'est plus intégrable ; undefined si on ne sait pas. */
async function describe(id) {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=https://youtu.be/${id}`, {
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (res?.ok) return res.json().catch(() => undefined);
  return [400, 401, 403, 404].includes(res?.status) ? null : undefined;
}

/** Page du wiki → vidéos citées. */
async function wikiLinks() {
  const links = {};
  for (const host of ["*.youtube.com", "youtu.be"]) {
    let next = {};
    do {
      const query = { action: "query", list: "exturlusage", euquery: host, euprotocol: "https", eunamespace: 0 };
      const data = await getJson(
        `${WIKI}?${new URLSearchParams({ ...query, eulimit: 500, euprop: "title|url", format: "json", ...next })}`,
      );
      for (const { title, url } of data.query.exturlusage) {
        const id = url.match(/(?:youtu\.be\/|[?&]v=|\/embed\/)([\w-]{11})/)?.[1];
        if (id) (links[title] ??= new Set()).add(id);
      }
      next = data.continue;
      await wait(500);
    } while (next);
  }
  return links;
}

/** Durées des paroles synchronisées connues de LRCLIB. */
async function lyricsDurations({ title, artist }) {
  const lead = artist.split(/ feat\.? | & | et |, /i)[0];
  for (const query of [`${lead} ${title}`, title]) {
    const tracks = await getJson(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`);
    const durations = tracks.filter((t) => t.syncedLyrics && t.duration).map((t) => t.duration);
    if (durations.length) return durations;
  }
  return [];
}

/** Durées lues dans le lecteur YouTube intégré, comme dans l'application ; 0 si la vidéo n'y est pas lisible. */
async function readDurations(ids) {
  const browser = await chromium.launch(
    process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" },
  );
  const durations = {};
  const queue = [...ids];
  const work = async () => {
    const page = await browser.newPage();
    await page.goto(SITE);
    await page.evaluate(
      () =>
        new Promise((ready) => {
          window.onYouTubeIframeAPIReady = () => {
            const host = document.body.appendChild(document.createElement("div"));
            const onReady = () => (window.player.mute(), ready());
            const onError = (e) => (window.failed = e.data);
            window.player = new YT.Player(host, { videoId: "bb-DKKRN4o8", events: { onReady, onError } });
          };
          const script = document.createElement("script");
          script.src = "https://www.youtube.com/iframe_api";
          document.head.append(script);
        }),
    );
    for (let id; (id = queue.shift());)
      durations[id] = await page
        .evaluate(async (id) => {
          window.failed = 0;
          window.player.loadVideoById(id);
          for (let i = 0; i < 50; i++) {
            await new Promise((done) => setTimeout(done, 120));
            if (window.failed && i > 2) return 0;
            if (window.player.getVideoData?.().video_id !== id || !window.player.getDuration()) continue;
            await new Promise((done) => setTimeout(done, 250));
            return window.failed ? 0 : Math.round(window.player.getDuration());
          }
          return 0;
        }, id)
        .catch(() => 0);
  };
  await Promise.all(Array.from({ length: 6 }, work));
  await browser.close();
  return durations;
}

// Une vidéo qui affiche les paroles soufflerait la réponse.
const UNWANTED =
  /karaok|lyric|parole|letra|subtitle|sous titre|cover|instrumental|tuto|parodie|medley|remix|oubliez pas|noplp|playback|speed up|reaction/;
const LIVE = /\blive\b|concert|olympia|bercy|en public|acoustique|acoustic|symphoni|zenith|taratata|\bina\b/;

/** Note d'une vidéo d'après son titre et sa chaîne ; null si ce n'est visiblement pas la chanson. */
function rate(song, { title, author_name: author }) {
  const text = plain(title);
  const all = `${text} ${plain(author)}`.replaceAll(" ", "");
  const lead = plain(song.artist.split(/ feat\.? | & | et |, /i)[0]).replaceAll(" ", "");
  if (UNWANTED.test(text) && !UNWANTED.test(plain(song.title))) return null;
  if (!all.includes(plain(song.title).replaceAll(" ", "")) && !all.includes(lead)) return null;
  return (/ - Topic$|VEVO$/.test(author) ? 2 : 0) + (/offici|audio/.test(text) ? 1 : 0) - (LIVE.test(text) ? 4 : 0);
}

const videos = JSON.parse(await readFile(FILE, "utf8"));
const { songs } = JSON.parse(await readFile("public/catalogue.json", "utf8"));
const keyOf = (song) => `${song.title}|${song.artist}`;

// 1. Vidéos disparues. Beaucoup d'un coup : c'est YouTube qui refuse de répondre, on ne touche à rien.
const known = Object.keys(videos);
const states = await each(known, 6, (key) => describe(videos[key][0]));
const dead = known.filter((_, i) => states[i] === null);
if (dead.length > known.length * 0.05 + 5)
  throw new Error(`${dead.length} vidéos semblent disparues : fichier conservé`);
console.log(
  `${known.length} vidéos, dont ${dead.length} disparues et ${states.filter((s) => s === undefined).length} non vérifiées`,
);
const lost = Object.fromEntries(dead.map((key) => [key, videos[key][0]]));
for (const key of dead) delete videos[key];

// 2. Vidéos manquantes, les chansons les plus jouées récemment d'abord.
const links = await wikiLinks();
const recent = (s) => s.classic[1] + s.same[1];
const total = (s) => s.classic[0] + s.same[0];
const missing = songs
  .filter((s) => !videos[keyOf(s)] && links[s.page ?? s.title])
  .sort((a, b) => recent(b) - recent(a) || total(b) - total(a))
  .slice(0, LIMIT);
const choices = await each(missing, 6, async (song) => {
  const found = [];
  for (const id of links[song.page ?? song.title]) {
    const info = id !== lost[keyOf(song)] && (await describe(id));
    const score = info ? rate(song, info) : null;
    if (score !== null) found.push({ id, score, name: `${info.title} / ${info.author_name}` });
  }
  return found;
});
const durations = await readDurations(new Set(choices.flat().map((c) => c.id)));
let added = 0;
await each(missing, 4, async (song) => {
  const named = choices[missing.indexOf(song)].sort((a, b) => b.score - a.score);
  const found = named.filter((c) => durations[c.id]);
  // Intégrable, mais bloquée dans le pays où tourne ce script : l'application lira la durée elle-même.
  const blocked = named.find((c) => !c.name.endsWith("VEVO"));
  if (!found.length && blocked) {
    videos[keyOf(song)] = [blocked.id, null, true];
    added++;
    return;
  }
  if (!found.length) {
    if (process.env.VERBOSE)
      console.log(`${keyOf(song)} => rien (${choices[missing.indexOf(song)].map((c) => c.name)})`);
    return;
  }
  const lyrics = await lyricsDurations(song).catch(() => null);
  if (!lyrics) return;
  for (const c of found) c.synced = lyrics.some((d) => Math.abs(d - durations[c.id]) <= MAX_GAP);
  const best = found.sort((a, b) => b.synced - a.synced || b.score - a.score)[0];
  videos[keyOf(song)] = [best.id, durations[best.id], ...(best.synced ? [] : [true])];
  added++;
  if (process.env.VERBOSE) console.log(`${keyOf(song)} => ${best.name}${best.synced ? "" : " (à caler)"}`);
});
console.log(`${missing.length} chansons cherchées, ${added} vidéos trouvées`);

const lines = Object.keys(videos)
  .sort()
  .map((key) => `${JSON.stringify(key)}: ${JSON.stringify(videos[key])}`);
await writeFile(FILE, `{\n${lines.join(",\n")}\n}\n`);
