import { normalize, toWords, type Line } from "./text.ts";

/** Mots chantés, mots sans les lignes répétées, et débit en mots par minute. */
export type Stats = [words: number, fresh: number, speed: number];

/** Mesure une chanson ; null si les paroles sont trop courtes pour en juger. */
export function measure(lines: Line[]): Stats | null {
  const heard = new Set<string>();
  const speeds: number[] = [];
  let total = 0;
  let fresh = 0;
  lines.forEach(({ t, text }, i) => {
    const words = toWords(text).map(normalize);
    const key = words.join(" ");
    total += words.length;
    if (!heard.has(key)) fresh += words.length;
    heard.add(key);
    const length = lines[i + 1]?.t - t;
    if (words.length > 2 && length > 0.5) speeds.push((60 * words.length) / length);
  });
  // Débit de la ligne médiane : les pauses entre couplets ne comptent pas.
  speeds.sort((a, b) => a - b);
  return total > 20 && speeds.length > 5 ? [total, fresh, Math.round(speeds[speeds.length >> 1])] : null;
}

export const LEVELS = { facile: "Facile", moyenne: "Moyenne", difficile: "Difficile" };
export type Level = keyof typeof LEVELS;

/** Texte à retenir plus débit : les deux pèsent à peu près selon leur importance (médianes : 170 mots et 105 mots/min). */
export const effort = ([, fresh, speed]: Stats) => fresh + speed;

/** Seuils posés pour que chaque niveau regroupe environ un tiers des chansons de l'émission. */
export const level = (stats: Stats): Level =>
  effort(stats) < 245 ? "facile" : effort(stats) < 315 ? "moyenne" : "difficile";

export const describe = (stats: Stats) =>
  `${LEVELS[level(stats)]} · ${stats[0]} mots, dont ${stats[1]} à retenir · ${stats[2]} mots/min`;
