export type Line = { t: number; text: string };
export type Gap = { line: number; words: string[]; spans: number };

export const POINTS_PER_WORD = 10;

/** Partie de la chanson où couper, en proportion des lignes. */
export const MOMENTS = {
  "Au hasard": [0, 1],
  Début: [0, 0.33],
  Milieu: [0.33, 0.67],
  Fin: [0.67, 1],
} as const;
export type Moment = keyof typeof MOMENTS;

export const toWords = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

/** Ignore casse, accents, ponctuation et apostrophes. */
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");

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

/** Choisit où couper : au début d'une ligne, dans la partie demandée. */
export function pickGap(lines: Line[], size: number, moment: Moment, random = Math.random): Gap | null {
  const [from, to] = MOMENTS[moment];
  const all: Gap[] = [];
  lines.forEach((line, i) => {
    // Jamais la toute première ligne : il faut un peu d'élan.
    if (i === 0 || i < lines.length * from || i >= lines.length * to) return;
    if (!toWords(line.text).length) return;
    // Une simple répétition de la ligne précédente donnerait la réponse.
    if (normalize(line.text) === normalize(lines[i - 1].text)) return;
    const words: string[] = [];
    let spans = 0;
    while (words.length < size && lines[i + spans]?.text) words.push(...toWords(lines[i + spans++].text));
    if (words.length >= size) all.push({ line: i, words: words.slice(0, size), spans });
  });
  return all[Math.floor(random() * all.length)] ?? null;
}

export const check = (expected: string[], answer: string[]) =>
  expected.map((w, i) => normalize(w) === normalize(answer[i] ?? ""));
