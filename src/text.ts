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

const isWord = (s: string) => /[\p{L}\p{N}]/u.test(s);

/** Mots séparés par des espaces seulement : « s'amuser » en est un. */
export const toChunks = (s: string) => s.split(/\s+/).filter(isWord);

const ELISION = "(?:[cdjlmnst]|(?:jus|puis|lors|quoi)?qu)['’]";
const STARTS = new RegExp(`^[^\\p{L}\\p{N}]*${ELISION}(?=[\\p{L}\\p{N}])`, "iu");
const ALONE = new RegExp(`^[^\\p{L}\\p{N}]*${ELISION}$`, "iu");
/** Une lettre avalée dans un mot, et non deux mots : « s'rai », « d'jà ». */
const SWALLOWED =
  /^[^\p{L}\p{N}]*(?:s['’](?:ra|rai|ras|rais|rait|ront|rez|rons|raient|riez|rions|maine|cond|conde|crets?)|d['’](?:jà|main|vant|puis|hors|bout|dans|ssus|ssous|venir|mand\p{L}*)|m['’](?:sieur|man)|c['’]mon)(?!\p{L})/iu;

/** « s' » de « s'amuser » : un mot à part, collé au suivant. */
export const isElision = (word: string) => ALONE.test(word);

/** Mots comptés comme dans l'émission, et leur place dans le texte : « s'amuser » en fait deux, « peut-être » un seul. */
export const locateWords = (s: string) =>
  [...s.matchAll(/\S+/g)].flatMap(({ 0: chunk, index }) => {
    if (!isWord(chunk)) return [];
    const words: { text: string; at: number }[] = [];
    let at = 0;
    for (let start; !SWALLOWED.test(chunk.slice(at)) && (start = chunk.slice(at).match(STARTS)); at += start[0].length)
      words.push({ text: start[0], at: index + at });
    return [...words, { text: chunk.slice(at), at: index + at }];
  });

export const toWords = (s: string) => locateWords(s).map((w) => w.text);

/** Réunit des mots en texte, sans espace après une élision. */
export const joinWords = (words: string[]) =>
  words.reduce((s, w, i) => s + (i && !isElision(words[i - 1]) ? " " : "") + w, "");

/** Ignore casse, accents, ponctuation et apostrophes. */
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");

/** Même mot, élision comprise : « j' » vaut « je », « l' » vaut « la ». */
export function sameWord(a: string, b: string) {
  if (normalize(a) === normalize(b)) return true;
  const [short, long] = isElision(a) ? [a, b] : [b, a];
  const key = normalize(short);
  return isElision(short) && (normalize(long) === `${key}e` || (key === "l" && normalize(long) === "la"));
}
