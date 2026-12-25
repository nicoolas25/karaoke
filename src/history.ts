import { loadSongs, saveSongs } from "./songs";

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
  /** Chanson entière : première et dernière ligne chantées, et lignes ratées. */
  whole?: { from: number; to: number; missed: Aim[] };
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
        ...(isText(p.kind) && { kind: p.kind }),
        ...(isText(p.moment) && { moment: p.moment }),
        ...(isText(p.passage) && { passage: p.passage }),
        ...(whole ? { whole: { from: w.from, to: w.to, missed: w.missed.map(readAim) } } : { aim: readAim(p.aim) }),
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

/** Ajoute une partie, ou corrige celle qu'on vient d'enregistrer. */
export const addPlay = (plays: Play[], play: Play) => [...plays.filter((p) => !samePlay(p, play)), play];
