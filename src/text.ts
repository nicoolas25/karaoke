/** `count` mots à partir du mot `from`, et ce que chante le disque à leur place (rien si vide). */
export type Version = { from: number; count: number; lrc: string };

export type Line = {
  t: number;
  text: string;
  /** Mots de l'émission qui diffèrent des paroles synchronisées. */
  versions?: Version[];
  /** Paroles synchronisées, quand elles diffèrent. */
  lrc?: string;
};

export const toWords = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

/** Ignore casse, accents, ponctuation et apostrophes. */
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");
