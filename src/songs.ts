import type { Line } from "./game";

export type Song = {
  videoId: string;
  title: string;
  artist: string;
  lines: Line[];
  /** Secondes à ajouter aux paroles pour coller à la vidéo. */
  offset: number;
  best: number;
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
