import { normalize, toChunks, type Line } from "./text.ts";

/** Mots entre deux espaces (« s'amuser » en fait un, comme dans data/stats.json) : mots chantés, mots sans les lignes répétées, et débit en mots par minute. */
export type Stats = [words: number, fresh: number, speed: number];

/** Mesure une chanson ; null si les paroles sont trop courtes pour en juger. */
export function measure(lines: Line[]): Stats | null {
  const heard = new Set<string>();
  const speeds: number[] = [];
  let total = 0;
  let fresh = 0;
  lines.forEach(({ t, text }, i) => {
    const words = toChunks(text).map(normalize);
    const key = words.join(" ");
    total += words.length;
    if (!heard.has(key)) fresh += words.length;
    heard.add(key);
    const length = lines[i + 1]?.t - t;
    if (words.length > 2 && length > 0.5) speeds.push((60 * words.length) / length);
  });
  // Débit de la ligne médiane : les pauses entre couplets ne comptent pas.
  speeds.sort((a, b) => a - b);
  const speed = Math.round(speeds[speeds.length >> 1]);
  // Au-delà de 300 mots par minute, ce sont les temps des paroles qui sont faux.
  return total > 20 && speeds.length > 5 && speed <= 300 ? [total, fresh, speed] : null;
}

export const LEVELS = { facile: "Facile", moyenne: "Moyenne", difficile: "Difficile" };
export type Level = keyof typeof LEVELS;

/** Texte à retenir plus débit : les deux pèsent à peu près selon leur importance (médianes : 167 mots et 100 mots/min). */
export const effort = ([, fresh, speed]: Stats) => fresh + speed;

/** Seuils posés pour que chaque niveau regroupe environ un tiers des chansons de l'émission. */
export const level = (stats: Stats): Level =>
  effort(stats) < 235 ? "facile" : effort(stats) < 305 ? "moyenne" : "difficile";

/** En bref, pour les cartes de chansons. */
export const brief = (stats: Stats) => `${LEVELS[level(stats)]} · ${stats[0]} mots`;

export const describe = (stats: Stats) =>
  `${LEVELS[level(stats)]} · ${stats[0]} mots, dont ${stats[1]} à retenir · ${stats[2]} mots/min`;
