import { locate } from "./aim";
import type { Aim } from "./history";
import { pace, sungLength, syllables } from "./rhythm";
import { RULES, type Rules } from "./rules";
import { analyse, isFiller, type Kind } from "./structure";
import { isElision, joinWords, locateWords, normalize, sameWord, toChunks, toWords, type Line } from "./text";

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
  /** Pourquoi ici, en français. */
  why: string;
};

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
  rules?: Rules;
};

export type Candidate = {
  line: number;
  last: number;
  from: number;
  words: string[];
  /** Déjà demandé dans l'émission. */
  known: boolean;
  atEnd: boolean;
  breathes: boolean;
  /** Part des mots déjà chantés plus tôt. */
  heard: number;
  weight: number;
};

/** Passages que le tirage peut donner à deviner, avec leurs chances relatives. Les règles sont décrites dans rules.ts. */
export function candidates(
  lines: Line[],
  size: number,
  moment: Moment,
  passage: Passage = "tous",
  { asked = [], played = new Set(), rules = RULES }: Options = {},
): Candidate[] {
  const kinds = analyse(lines);
  const rate = pace(lines);
  const words = lines.flatMap((l, line) =>
    toWords(l.text).map((text, from) => ({ text, key: normalize(text), line, from })),
  );
  // Pour les mots déjà chantés, « c'est » ne fait qu'un : sinon, tous les « c'est » se ressembleraient.
  const keys = lines.flatMap((l) => toChunks(l.text).map(normalize));
  let rank = -1;
  const chunkOf = words.map((_, i) => (isElision(words[i - 1]?.text ?? "") ? rank : ++rank));
  const intro = new Set([...new Set(words.map((w) => w.line))].slice(0, rules.skipped));
  const favoured = rules.askedShare > 0;
  // Sans espaces : les passages déjà enregistrés comptaient les mots autrement.
  const wanted = new Set(asked.map((a) => a.replaceAll(" ", "")));

  // Où chaque paire de mots voisins est chantée pour la première fois.
  const first = new Map<string, number>();
  keys.forEach((key, i) => {
    const pair = `${key} ${keys[i + 1]}`;
    if (!first.has(pair)) first.set(pair, i);
  });
  /** Part des mots déjà chantés plus tôt. Un mot compte s'il l'a été à côté du même voisin. */
  const heardShare = (from: number, to: number) => {
    const start = chunkOf[from];
    const count = chunkOf[to] - start + 1;
    if (count === 1) return keys.indexOf(keys[start]) === start ? 0 : 1;
    const heard = Array.from(
      { length: count - 1 },
      (_, k) => first.get(`${keys[start + k]} ${keys[start + k + 1]}`)! < start - 1,
    );
    return keys.slice(start, start + count).filter((_, k) => heard[k] || heard[k - 1]).length / count;
  };

  const breath = (line: number) => (lines[line + 1]?.t ?? Infinity) - lines[line].t - sungLength(lines, line, rate);
  const breaths = lines.flatMap((l, i) => (l.text ? [breath(i)] : [])).sort((a, b) => a - b);
  const usual = breaths[breaths.length >> 1];

  const consider = (start: number, count: number): Candidate[] => {
    const w = words[start];
    const end = words[start + count - 1];
    // Comme dans l'émission, jamais de coupure juste après une apostrophe.
    if (!end || isElision(words[start - 1]?.text ?? "") || intro.has(w.line) || (!rules.replay && played.has(end.line)))
      return [];
    if (passage !== "tous" && kinds[w.line] !== passage) return [];
    const heard = heardShare(start, start + count - 1);
    if (heard && rules.heard < 100 && heard >= rules.heard / 100) return [];
    const chosen = words.slice(start, start + count);
    if (!rules.fillers && isFiller(chosen.map((c) => c.text))) return [];

    const known = wanted.has(chosen.map((c) => c.key).join(""));
    const atEnd = words[start + count]?.line !== end.line;
    const free = known && favoured;
    if (!free && (count !== size || (rules.lineEnd && !atEnd) || (rules.lineStart && w.from > 0))) return [];

    const breathes = atEnd && breath(end.line) >= usual;
    const place = ((start + count) / words.length) * 100;
    const zone = place < rules.startZone ? rules.startWeight : place < rules.endZone ? 100 : rules.endWeight;
    const weight = (w.line === end.line ? rules.oneLine : 1) * (breathes ? rules.breath : 1) * (zone / 100);
    const text = chosen.map((c) => c.text);
    return [{ line: w.line, last: end.line, from: w.from, words: text, known, atEnd, breathes, heard, weight }];
  };
  const sizes = [size];
  for (let k = 1; favoured && k <= rules.askedMargin; k++) sizes.push(size + k, ...(size > k ? [size - k] : []));
  const all = words.flatMap((_, start) => sizes.flatMap((count) => consider(start, count)));

  // À défaut de passage dans la partie demandée, on peut prendre au plus près.
  const [from, to] = MOMENTS[moment];
  const away = (c: Candidate) => {
    const place = c.line / lines.length;
    return Math.max(from - place, place - to, 0);
  };
  const nearest = rules.nearest ? Math.min(...all.map(away)) : 0;
  const near = all.filter((c) => away(c) <= (nearest && nearest + 0.05));

  // Les passages de l'émission se partagent la part des tirages qui leur revient.
  const known = near.filter((c) => c.known).length;
  const share = rules.askedShare / 100;
  const others = near.reduce((sum, c) => sum + (c.known ? 0 : c.weight), 0);
  return near
    .map((c) => {
      if (!known || !favoured) return c;
      if (!c.known) return share === 1 ? { ...c, weight: 0 } : c;
      return { ...c, weight: share < 1 && others ? (others * share) / (1 - share) / known : 1 };
    })
    .filter((c) => c.weight > 0);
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
  const total = pool.reduce((sum, c) => sum + c.weight, 0);
  let draw = random() * total;
  const pick = pool.find((c) => (draw -= c.weight) < 0) ?? pool.at(-1);
  if (!pick) return null;
  return gapAt(lines, pick, pick.known, explain(pick, pick.weight / total));
}

/** Début d'une ligne, avant son mot `from`. */
export const startOf = (text: string, from: number) => text.slice(0, locateWords(text)[from]?.at).trim();

type Place = Pick<Candidate, "line" | "from" | "last" | "words">;

function gapAt(lines: Line[], { line, from, last, words }: Place, asked: boolean, why: string): Gap {
  const part = syllables(startOf(lines[line].text, from)) / syllables(lines[line].text);
  const t = lines[line].t + sungLength(lines, line, pace(lines)) * part;
  return { line, from, words, spans: last - line + 1, t, asked, why };
}

/** Coupure sur un passage déjà joué ; null s'il n'est plus dans les paroles. */
export function reviewGap(lines: Line[], aim: Aim): Gap | null {
  const place = locate(lines, aim);
  return place && gapAt(lines, place, false, "c'est un passage à revoir.");
}

/** Pourquoi la coupure est tombée là. */
function explain(c: Candidate, chance: number): string {
  const reasons = [
    c.known && "passage déjà demandé dans l'émission",
    c.from === 0 && c.atEnd
      ? c.line === c.last
        ? "une ligne entière"
        : "des lignes entières"
      : [c.atEnd && "fin de ligne", c.line === c.last && "sur une seule ligne"].filter(Boolean).join(", "),
    c.breathes && "avant une respiration",
    c.heard ? `${Math.round(c.heard * 100)} % des mots déjà chantés` : "paroles jamais chantées avant",
  ].filter(Boolean);
  return `${reasons.join(", ")}. ${chance > 0.99 ? "C'était le seul endroit possible." : `Environ ${Math.max(1, Math.round(chance * 100))} % de chances.`}`;
}

export const check = (expected: string[], answer: string[]) =>
  expected.map((w, i) => !!answer[i] && !isInitial(answer[i]) && sameWord(w, answer[i]));

/** Mots d'une réponse et leur place dans le texte. */
export function readAnswer(answer: string, expected: string[]) {
  const words = locateWords(answer).map(({ text, at }) => ({ text, at, end: at + text.length }));
  // « samuser », écrit sans apostrophe, vaut « s'amuser » si c'est bien le mot attendu.
  expected.forEach((w, i) => {
    const next = expected[i + 1];
    if (!next || !words[i] || !isElision(w) || normalize(words[i].text) !== normalize(w + next)) return;
    const { at, end } = words[i];
    words.splice(i, 1, { text: w, at, end: at + 1 }, { text: next, at: at + 1, end });
  });
  // Un mot de trop : il a été écrit devant une initiale, sans la remplacer.
  while (words.length > expected.length && words.some((w) => isInitial(w.text)))
    words.splice(
      words.findIndex((w) => isInitial(w.text)),
      1,
    );
  return words;
}

export const initial = (word: string) => `${normalize(word)[0]}…`;
/** Initiale mise à la place d'un mot, comme « s… ». */
export const isInitial = (word: string) => /^[a-z0-9]…$/.test(word);

/**
 * Compare une réponse aux initiales : un mot dont l'initiale va reste, même décalé par un mot en trop ou oublié ;
 * les autres sont écartés (`out`, par case) et laissent la place à l'initiale.
 * Après le dernier mot gardé, rien n'est écrit : l'écran montre les initiales.
 */
export function withInitials(answer: string[], expected: string[]): { kept: string[]; out: Record<number, string> } {
  const words = answer.filter((w) => !isInitial(w));
  // Le plus de mots gardés, au plus près de leur place. `slots` : mot choisi pour chaque case.
  type Best = { score: number; slots: (number | undefined)[] };
  let row: Best[] = Array.from({ length: words.length + 1 }, () => ({ score: 0, slots: [] }));
  expected.forEach((w, i) => {
    const next: Best[] = [{ score: 0, slots: [...row[0].slots, undefined] }];
    words.forEach((word, k) => {
      const options = [{ score: row[k + 1].score, slots: [...row[k + 1].slots, undefined] }];
      if (initial(word) === initial(w))
        options.unshift({ score: row[k].score + 1 - Math.abs(i - k) / 100, slots: [...row[k].slots, k] });
      // Même nombre de cases que les autres choix, sans ce mot.
      options.push(next[k]);
      next.push(options.reduce((a, b) => (b.score > a.score ? b : a)));
    });
    row = next;
  });
  const { slots } = row.at(-1)!;

  const out: Record<number, string> = {};
  words.forEach((word, k) => {
    if (slots.includes(k)) return;
    // Entre les mots gardés qui l'entourent : la case libre la plus proche, sinon celle du mot suivant.
    const after = slots.findLastIndex((s) => s !== undefined && s < k) + 1;
    const next = slots.findIndex((s) => s !== undefined && s > k);
    const until = next < 0 ? expected.length : next;
    const free = expected.map((_, i) => i).filter((i) => i >= after && i < until && !(i in out));
    const slot = free.length
      ? free.reduce((a, b) => (Math.abs(b - k) < Math.abs(a - k) ? b : a))
      : Math.min(until, expected.length - 1);
    out[slot] = slot in out ? joinWords([out[slot], word]) : word;
  });
  const size = slots.findLastIndex((s) => s !== undefined) + 1;
  return { kept: slots.slice(0, size).map((s, i) => (s === undefined ? initial(expected[i]) : words[s])), out };
}
