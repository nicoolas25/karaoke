import { pace, sungLength, syllables } from "./rhythm";
import { analyse, isFiller, type Kind } from "./structure";
import { normalize, toWords, type Line } from "./text";

export type Gap = {
  /** Ligne où commence le passage à deviner, et nombre de mots chantés avant lui dans cette ligne. */
  line: number;
  from: number;
  words: string[];
  /** Nombre de lignes touchées. */
  spans: number;
  /** Instant de la coupure. */
  t: number;
  /** Passage déjà demandé dans l'émission. */
  asked: boolean;
};

export const POINTS_PER_WORD = 10;

/** Partie de la chanson où couper, en proportion des lignes. */
export const MOMENTS = {
  "Au hasard": [0, 1],
  Début: [0, 0.33],
  Milieu: [0.33, 0.67],
  Fin: [0.67, 1],
} as const;
export type Moment = keyof typeof MOMENTS;
export type Passage = Kind | "tous";

export function parseLrc(lrc: string): Line[] {
  const shift = Number(lrc.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] ?? 0) / 1000;
  return lrc
    .split("\n")
    .flatMap((raw) => {
      const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
      const text = raw.replace(/\[[^\]]*\]|<[^>]*>/g, "").trim();
      return stamps.map((m) => ({ t: Number(m[1]) * 60 + Number(m[2]) - shift, text }));
    })
    .sort((a, b) => a.t - b.t);
}

type Options = {
  /** Passages demandés dans l'émission, mots normalisés séparés par des espaces. */
  asked?: string[];
  /** Dernières lignes des passages déjà joués. */
  played?: Set<number>;
};

/**
 * Passages que le tirage peut donner à deviner. Comme dans l'émission, ils finissent avec une ligne ;
 * ils n'ont jamais été chantés plus tôt. Les passages demandés dans l'émission sont favorisés.
 */
export function candidates(
  lines: Line[],
  size: number,
  moment: Moment,
  passage: Passage = "tous",
  { asked = [], played = new Set() }: Options = {},
) {
  const kinds = analyse(lines);
  const rate = pace(lines);
  const words = lines.flatMap((l, line) =>
    toWords(l.text).map((text, from) => ({ text, key: normalize(text), line, from })),
  );
  const keys = words.map((w) => w.key);

  // Où chaque paire de mots voisins est chantée pour la première fois.
  const first = new Map<string, number>();
  keys.forEach((key, i) => {
    const pair = `${key} ${keys[i + 1]}`;
    if (!first.has(pair)) first.set(pair, i);
  });
  const isNew = (start: number) => {
    if (size === 1) return keys.indexOf(keys[start]) === start;
    const heard = Array.from(
      { length: size - 1 },
      (_, k) => first.get(`${keys[start + k]} ${keys[start + k + 1]}`)! < start - 1,
    );
    return keys.slice(start, start + size).filter((_, k) => heard[k] || heard[k - 1]).length < size / 2;
  };

  const breath = (line: number) => (lines[line + 1]?.t ?? Infinity) - lines[line].t - sungLength(lines, line, rate);
  const breaths = lines.flatMap((l, i) => (l.text ? [breath(i)] : [])).sort((a, b) => a - b);
  const usual = breaths[breaths.length >> 1];

  const all = words.flatMap((w, start) => {
    const end = words[start + size - 1];
    // Jamais la toute première ligne : il faut un peu d'élan.
    if (!end || w.line === words[0].line || played.has(end.line) || !isNew(start)) return [];
    if (passage !== "tous" && kinds[w.line] !== passage) return [];
    const chosen = words.slice(start, start + size);
    if (isFiller(chosen.map((c) => c.text))) return [];
    const known = asked.includes(chosen.map((c) => c.key).join(" "));
    if (!known && words[start + size]?.line === end.line) return [];
    // Comme dans l'émission : plutôt sur une seule ligne, avant une respiration, ni au tout début ni vers la fin.
    const place = (start + size) / words.length;
    const weight =
      (w.line === end.line ? 3 : 1) *
      (breath(end.line) >= usual ? 3 : 1) *
      (place < 0.08 ? 0.1 : place < 0.6 ? 1 : 0.3);
    return [{ line: w.line, last: end.line, from: w.from, words: chosen.map((c) => c.text), known, weight }];
  });

  // À défaut de passage dans la partie demandée, on prend au plus près.
  const [from, to] = MOMENTS[moment];
  const away = (c: (typeof all)[number]) => {
    const place = c.line / lines.length;
    return Math.max(from - place, place - to, 0);
  };
  const nearest = Math.min(...all.map(away));
  const near = all.filter((c) => away(c) <= (nearest && nearest + 0.05));
  // Un tirage sur deux tombe sur un passage déjà demandé dans l'émission, quand il y en a.
  const known = near.filter((c) => c.known).length;
  const others = near.reduce((sum, c) => sum + (c.known ? 0 : c.weight), 0);
  return near.map((c) => (c.known ? { ...c, weight: others / known || 1 } : c));
}

/** Tire au sort les mots à deviner. */
export function pickGap(
  lines: Line[],
  size: number,
  moment: Moment,
  passage: Passage = "tous",
  { random = Math.random, ...options }: Options & { random?: () => number } = {},
): Gap | null {
  const pool = candidates(lines, size, moment, passage, options);
  let draw = random() * pool.reduce((sum, c) => sum + c.weight, 0);
  const pick = pool.find((c) => (draw -= c.weight) < 0) ?? pool.at(-1);
  if (!pick) return null;
  const { line, from, words, known } = pick;
  const part = syllables(toWords(lines[line].text).slice(0, from).join(" ")) / syllables(lines[line].text);
  return {
    line,
    from,
    words,
    spans: pick.last - line + 1,
    t: lines[line].t + sungLength(lines, line, pace(lines)) * part,
    asked: known,
  };
}

export const check = (expected: string[], answer: string[]) =>
  expected.map((w, i) => normalize(w) === normalize(answer[i] ?? ""));
