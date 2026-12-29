import { isElision, toChunks, type Line } from "./text";

/** Syllabes chantées, à peu près : les groupes de voyelles, sans le « e » muet final. */
export const syllables = (text: string) =>
  toChunks(text).reduce((sum, word) => {
    if (isElision(word)) return sum;
    const plain = word.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    const groups = plain.replace(/(?<=[aeiouy].*)(es?|ent)$/, "").match(/[aeiouyœæ]+/g);
    return sum + (groups?.length ?? 1);
  }, 0);

/** Débit de la chanson en secondes par syllabe, d'après les lignes qui s'enchaînent sans pause. */
export function pace(lines: Line[]) {
  const all = lines
    .flatMap((l, i) => (l.text && lines[i + 1] ? [(lines[i + 1].t - l.t) / syllables(l.text)] : []))
    .filter((s) => s > 0.05)
    .sort((a, b) => a - b);
  return all[Math.floor(all.length * 0.35)] ?? 0.3;
}

/** Durée chantée d'une ligne ; le reste, jusqu'à la suivante, est une respiration. */
export const sungLength = (lines: Line[], i: number, rate: number) =>
  Math.min((lines[i + 1]?.t ?? Infinity) - lines[i].t, syllables(lines[i].text) * rate);
