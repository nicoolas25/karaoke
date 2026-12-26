import { syllables } from "./rhythm";
import type { Line } from "./text";

/** Dernière ligne probablement chantée parmi `hidden`, en `seconds` de chant sans les passages instrumentaux. */
export function stopLine(lines: Line[], hidden: number[], seconds: number): number {
  const size = (i: number) => Math.max(1, syllables(lines[i].text));
  const gap = (i: number) => (lines[i + 1]?.t ?? Infinity) - lines[i].t;
  const paces = hidden
    .map((i) => gap(i) / size(i))
    .filter(Number.isFinite)
    .toSorted((a, b) => a - b);
  const pace = paces[Math.floor(paces.length / 2)] ?? 0.3;
  let best = hidden[0];
  let miss = Infinity;
  let end = 0;
  for (const i of hidden) {
    // Une ligne bien plus longue que son texte est suivie de musique.
    end += Math.min(gap(i), size(i) * pace * 1.5);
    if (Math.abs(end - seconds) < miss) [best, miss] = [i, Math.abs(end - seconds)];
  }
  return best;
}
