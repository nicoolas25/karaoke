import { analyse, isFiller, type Kind } from "./structure";
import { normalize, toWords, type Line } from "./text";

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

/**
 * Choisit où couper : au début d'une ligne, dans la partie et le passage demandés.
 * Les entrées de refrain et les pièges, plus intéressants, sortent trois fois plus souvent.
 */
export function pickGap(
  lines: Line[],
  size: number,
  moment: Moment,
  passage: Passage = "tous",
  random = Math.random,
): Gap | null {
  const kinds = analyse(lines);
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
    const gap = { line: i, words: words.slice(0, size), spans };
    if (words.length < size || isFiller(gap.words)) return;
    if (passage !== "tous" && kinds[i] !== passage) return;
    const chorusEntry = kinds[i] === "refrain" && kinds.slice(0, i).findLast(Boolean) === "couplet";
    all.push(...Array<Gap>(chorusEntry || kinds[i] === "piege" ? 3 : 1).fill(gap));
  });
  return all[Math.floor(random() * all.length)] ?? null;
}

export const check = (expected: string[], answer: string[]) =>
  expected.map((w, i) => normalize(w) === normalize(answer[i] ?? ""));
