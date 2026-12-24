export type Line = {
  t: number;
  text: string;
  /** Indices des mots de l'émission qui diffèrent des paroles synchronisées. */
  diff?: number[];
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
