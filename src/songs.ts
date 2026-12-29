import type { Line } from "./text";

/** Empreinte des paroles synchronisées : nombre de lignes, temps de la première et de la dernière. */
export type Print = [lines: number, first: number, last: number];

export type Song = {
  videoId: string;
  title: string;
  artist: string;
  /** Vide si les paroles sont à retélécharger (après un import, ou faute de place). */
  lines: Line[];
  /** Secondes à ajouter aux paroles pour coller à la vidéo. */
  offset: number;
  best: number;
  /** Page du wiki dont vient le texte, null s'il n'y en a pas d'exploitable ; absent tant qu'on n'a pas cherché. */
  wiki?: string | null;
  /** Passages demandés dans l'émission, mots normalisés séparés par des espaces. */
  asked?: string[];
  /** Où les paroles disparaissent dans « La même chanson », voir `parseSame`. */
  cut?: string;
  /** Paroles choisies sur LRCLIB. */
  track?: number;
  /** Paroles collées à la main : on ne saurait pas les retrouver. */
  pasted?: boolean;
  /** Date du dernier calage fait à la main. */
  saved?: number;
  print?: Print;
};

const KEY = "chansons";

export const keyOf = (s: { title: string; artist: string }) => `${s.title}|${s.artist}`;

/** Calage fait à la main, ou probable : la vidéo dure autant que les paroles. */
export type Sync = "sûr" | "probable";

/** Ce qu'on sait du calage d'une chanson, avec la vidéo qu'elle utilise. */
export function syncOf(entry?: { video?: string; sync?: unknown; exact?: boolean }, song?: Song): Sync | undefined {
  if (song && (song.saved || song.offset !== 0)) return "sûr";
  if (!entry || (song && song.videoId !== entry.video)) return undefined;
  return entry.sync ? "sûr" : entry.exact ? "probable" : undefined;
}

export const printOf = (lines: Line[]): Print => [lines.length, lines[0].t, lines.at(-1)!.t];
export const samePrint = (a: Print, b: Print) => a.every((v, i) => Math.abs(v - b[i]) < 0.02);

/** La chanson sans ses paroles, avec de quoi les retrouver. */
export function lighten({ asked: _, cut: __, ...song }: Song): Song {
  return song.lines.length ? { ...song, lines: [], print: printOf(song.lines) } : song;
}

export const loadSongs = (): Song[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
};

/** Faute de place, les chansons les plus anciennes perdent leurs paroles, retéléchargées à la prochaine ouverture. */
export function saveSongs(songs: Song[]) {
  for (let kept = [...songs]; ;) {
    try {
      return localStorage.setItem(KEY, JSON.stringify(kept));
    } catch (e) {
      const heavy = kept.flatMap((s, i) => (s.lines.length && !s.pasted ? [i] : []));
      // La première est la chanson en cours.
      const drop = heavy.slice(1).slice(-Math.ceil(heavy.length / 4));
      if (!drop.length) throw e;
      kept = kept.map((s, i) => (drop.includes(i) ? lighten(s) : s));
    }
  }
}
