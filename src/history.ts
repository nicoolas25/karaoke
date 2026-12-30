import { pointsFor, rescale } from "./points";
import { keyOf, loadSongs, saveSongs, type Song } from "./songs";

/** Un passage d'une chanson, sans ses mots : seulement leur empreinte, pour le retrouver. */
export type Aim = { line: number; from: number; size: number; hash: string };

/** Une partie jouée. Aucune parole : ce fichier peut circuler. */
export type Play = {
  date: number;
  /** « titre|artiste », comme dans la liste de l'émission. */
  song: string;
  video: string;
  /** Mots trouvés ; pour une chanson entière, lignes chantées juste. */
  right: number;
  /** Mots à trouver ; pour une chanson entière, lignes à chanter. */
  total: number;
  hint?: boolean;
  /** Passage à deviner. */
  aim?: Aim;
  /** Nature de la ligne coupée. */
  kind?: string;
  /** Réglages choisis, s'ils ne sont pas « Au hasard » et « Tous ». */
  moment?: string;
  passage?: string;
  /** Chanson entière : première et dernière ligne chantées, lignes ratées, et nombre de mots justes. */
  whole?: { from: number; to: number; missed: Aim[]; words?: number };
  /** Écartée : gardée, mais sans effet sur les progrès, la révision et les records. */
  out?: true;
};

const KEY = "parties";

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.length < 300;
const isAim = (a: any): a is Aim =>
  !!a && isNumber(a.line) && isNumber(a.from) && isNumber(a.size) && isText(a.hash) && a.size > 0;

const readAim = ({ line, from, size, hash }: Aim): Aim => ({ line, from, size, hash });

/** Ne garde que les parties valables et leurs champs connus. */
export function readPlays(saved: unknown): Play[] {
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((p): Play[] => {
    if (!p || !isNumber(p.date) || !isText(p.song) || !isText(p.video) || !isNumber(p.right)) return [];
    if (!isNumber(p.total) || p.total < 1 || p.right < 0 || p.right > p.total) return [];
    const w = p.whole;
    const whole = w && isNumber(w.from) && isNumber(w.to) && Array.isArray(w.missed) && w.missed.every(isAim);
    if (!whole && !isAim(p.aim)) return [];
    return [
      {
        date: p.date,
        song: p.song,
        video: p.video,
        right: p.right,
        total: p.total,
        ...(p.hint === true && { hint: true }),
        ...(p.out === true && { out: true }),
        ...(isText(p.kind) && { kind: p.kind }),
        ...(isText(p.moment) && { moment: p.moment }),
        ...(isText(p.passage) && { passage: p.passage }),
        ...(whole
          ? {
              whole: {
                from: w.from,
                to: w.to,
                missed: w.missed.map(readAim),
                ...(isNumber(w.words) && { words: w.words }),
              },
            }
          : { aim: readAim(p.aim) }),
      },
    ];
  });
}

export const loadPlays = (): Play[] => {
  try {
    return readPlays(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
  } catch {
    return [];
  }
};

export function savePlays(plays: Play[]) {
  const text = JSON.stringify(plays);
  try {
    localStorage.setItem(KEY, text);
  } catch {
    // Les scores comptent plus que les paroles, qu'on sait retélécharger : on leur fait de la place.
    const songs = loadSongs();
    localStorage.removeItem("chansons");
    try {
      localStorage.setItem(KEY, text);
    } finally {
      saveSongs(songs);
    }
  }
}

export const won = (p: Play) => p.right === p.total;

const samePlay = (a: Play, b: Play) => a.date === b.date && a.song === b.song;

/** Réunit deux historiques, sans doublon, du plus ancien au plus récent. */
export const mergePlays = (own: Play[], other: Play[]) => {
  const known = new Set(own.map((p) => `${p.date}|${p.song}`));
  return [...own, ...other.filter((p) => !known.has(`${p.date}|${p.song}`))].sort((a, b) => a.date - b.date);
};

/** Ajoute une partie, ou corrige celle qu'on vient d'enregistrer. `out` : elle ne compte pas. */
export function addPlay(plays: Play[], play: Play, out = false): Play[] {
  const old = plays.find((p) => samePlay(p, play));
  const aside = old ? old.out : out;
  return [...plays.filter((p) => p !== old), { ...play, ...(aside && { out: true }) }];
}

export const counted = (plays: Play[]) => plays.filter((p) => !p.out);

/** Meilleur score d'une chanson, d'après les parties qui comptent. */
export const record = (plays: Play[], song: string) =>
  Math.max(0, ...wins(plays, song).map((p) => pointsFor(p.total, p.hint)));

const wins = (plays: Play[], song: string) => counted(plays).filter((p) => p.song === song && p.aim && won(p));

/** Records de l'ancien calcul, passés aux points de l'émission. */
export const rescaled = (songs: Song[], plays: Play[]) =>
  songs.map((s) => (s.best ? { ...s, best: rescale(s.best, wins(plays, keyOf(s))) } : s));

/** Chansons de l'appareil ; leurs records sont convertis une seule fois. */
export function loadScored(plays: Play[]): Song[] {
  const songs = loadSongs();
  if (localStorage.getItem("bareme")) return songs;
  const next = rescaled(songs, plays);
  try {
    localStorage.setItem("bareme", "émission");
    saveSongs(next);
  } catch {
    // Sans place pour le noter, on convertira à la prochaine visite.
  }
  return next;
}

/** Record d'avant l'historique : aucune partie ne l'explique. */
export const oldRecord = (song: Song, plays: Play[]) => (song.best > record(plays, keyOf(song)) ? song.best : 0);

/** Met les records à jour quand l'historique passe de `before` à `after`. */
export const withRecords = (songs: Song[], before: Play[], after: Play[]) =>
  songs.map((s) => {
    const best = Math.max(oldRecord(s, before), record(after, keyOf(s)));
    return best === s.best ? s : { ...s, best };
  });
