import type { Line } from "./text";

export type Song = {
  videoId: string;
  title: string;
  artist: string;
  lines: Line[];
  /** Secondes à ajouter aux paroles pour coller à la vidéo. */
  offset: number;
  best: number;
  /** Page du wiki dont vient le texte, null s'il n'y en a pas d'exploitable ; absent tant qu'on n'a pas cherché. */
  wiki?: string | null;
  /** Passages demandés dans l'émission, mots normalisés séparés par des espaces. */
  asked?: string[];
  /** Jouer avec les paroles synchronisées plutôt que celles de l'émission. */
  plain?: boolean;
};

const KEY = "chansons";

export const loadSongs = (): Song[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
};

export const saveSongs = (songs: Song[]) => localStorage.setItem(KEY, JSON.stringify(songs));
