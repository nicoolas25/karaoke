import { isSet, readDisplay, type Display } from "./display";
import { mergePlays, oldRecord, readPlays, record, rescaled, type Play } from "./history";
import { mergeResults, readResults, type Result } from "./match";
import { changed, readRules, type Rules } from "./rules";
import { keyOf, lighten, printOf, samePrint, type Print, type Song } from "./songs";

/** Tout ce que l'application garde sur l'appareil, sauf la clé YouTube. */
export type Saved = { songs: Song[]; plays: Play[]; rules: Rules; matches: Result[]; display: Display };

const APP = "a-vous-de-chanter";
/** 2 : records comptés avec les points de l'émission. */
const VERSION = 2;

/** Fichier de sauvegarde, sans aucune parole : il peut circuler. */
export const toFile = ({ songs, plays, rules, matches, display }: Saved, now = new Date()) =>
  JSON.stringify({
    app: APP,
    version: VERSION,
    date: now.toISOString(),
    songs: songs.map(({ videoId, title, artist, offset, best, wiki, plain, track, pasted, saved, ...song }) => {
      const { print } = lighten({ videoId, title, artist, offset, best, ...song });
      return { videoId, title, artist, offset, best, wiki, plain, track, pasted, saved, print };
    }),
    plays,
    matches,
    display,
    rules: Object.fromEntries(changed(rules).map((key) => [key, rules[key]])),
  });

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.length < 300;

function readSong(s: any): Song[] {
  if (!s || !/^[\w-]{11}$/.test(s.videoId) || !isText(s.title) || !isText(s.artist)) return [];
  if (!isNumber(s.offset) || Math.abs(s.offset) > 3600) return [];
  const print = Array.isArray(s.print) && s.print.length === 3 && s.print.every(isNumber) && (s.print as Print);
  return [
    {
      videoId: s.videoId,
      title: s.title,
      artist: s.artist,
      lines: [],
      offset: s.offset,
      best: isNumber(s.best) ? s.best : 0,
      ...((isText(s.wiki) || s.wiki === null) && { wiki: s.wiki }),
      ...(typeof s.plain === "boolean" && { plain: s.plain }),
      ...(isNumber(s.track) && { track: s.track }),
      ...(s.pasted === true && { pasted: true }),
      ...(isNumber(s.saved) && { saved: s.saved }),
      ...(print && { print }),
    },
  ];
}

/** Lit un fichier de sauvegarde ; lève une erreur lisible s'il n'en est pas un. */
export function fromFile(text: string): Saved & { date: string } {
  let file: any;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("Ce fichier n'est pas une sauvegarde, ou il est abîmé.");
  }
  if (file?.app !== APP || !Array.isArray(file.songs) || !Array.isArray(file.plays))
    throw new Error("Ce fichier n'est pas une sauvegarde de cette application.");
  if (!(file.version <= VERSION))
    throw new Error("Cette sauvegarde vient d'une version plus récente : rechargez la page, puis réessayez.");
  const songs: Song[] = file.songs.flatMap(readSong);
  const plays = readPlays(file.plays);
  return {
    date: isText(file.date) ? file.date : "",
    songs: file.version < 2 ? rescaled(songs, plays) : songs,
    plays,
    matches: readResults(file.matches),
    display: readDisplay(file.display),
    rules: readRules(file.rules && typeof file.rules === "object" ? file.rules : {}),
  };
}

/** Une chanson présente des deux côtés garde le calage le plus récent. */
function mergeSong(own: Song, other: Song): Song {
  if ((other.saved ?? 0) <= (own.saved ?? 0)) return own;
  const known = own.lines.length > 0 && other.print && samePrint(printOf(own.lines), other.print);
  return known ? { ...other, lines: own.lines, asked: own.asked, wiki: own.wiki } : other;
}

/** Réunit la sauvegarde et ce qui est déjà sur l'appareil, sans rien perdre. */
export function merge(own: Saved, other: Saved): Saved {
  const find = (list: Song[], s: Song) => list.find((o) => keyOf(o) === keyOf(s) || o.videoId === s.videoId);
  const plays = mergePlays(own.plays, other.plays);
  const mine = own.songs.map((s) => {
    const twin = find(other.songs, s);
    if (!twin) return s;
    const best = Math.max(oldRecord(s, own.plays), oldRecord(twin, other.plays), record(plays, keyOf(s)));
    return { ...mergeSong(s, twin), best };
  });
  return {
    songs: [...mine, ...other.songs.filter((s) => !find(own.songs, s))],
    plays,
    matches: mergeResults(own.matches, other.matches),
    display: isSet(own.display) ? own.display : other.display,
    // Mes règles modifiées l'emportent.
    rules: { ...other.rules, ...Object.fromEntries(changed(own.rules).map((key) => [key, own.rules[key]])) },
  };
}

/** Ce que changerait un import. */
export function compare(own: Saved, other: Saved) {
  const merged = merge(own, other);
  const names = new Set(other.songs.flatMap((s) => [keyOf(s), s.videoId]));
  return {
    newSongs: merged.songs.length - own.songs.length,
    newPlays: merged.plays.length - own.plays.length,
    newMatches: merged.matches.length - own.matches.length,
    lostMatches: merged.matches.length - other.matches.length,
    newSyncs: own.songs.filter((s, i) => s.offset !== merged.songs[i].offset || s.videoId !== merged.songs[i].videoId)
      .length,
    lostSongs: own.songs.filter((s) => !names.has(keyOf(s)) && !names.has(s.videoId)).length,
    lostPlays: merged.plays.length - other.plays.length,
    rules: changed(other.rules).length + (isSet(other.display) ? 1 : 0),
  };
}

const KEY = "sauvegarde";

/** Date du dernier export fait sur cet appareil, 0 s'il n'y en a pas. */
export const lastExport = () => Number(localStorage.getItem(KEY)) || 0;
export const noteExport = () => localStorage.setItem(KEY, String(Date.now()));

/** Parties et matchs joués depuis le dernier export. */
export const unsaved = (played: { date: number }[], date = lastExport()) => played.filter((p) => p.date > date).length;
/** Au-delà, l'accueil rappelle d'exporter. */
export const REMIND = 20;
