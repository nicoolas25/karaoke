/** Points d'un thème, et mots manquants (au moins, au plus), comme dans l'émission. */
export const LEVELS = [
  { points: 50, words: [8, 9] },
  { points: 40, words: [6, 7] },
  { points: 30, words: [4, 5] },
  { points: 20, words: [3, 3] },
  { points: 10, words: [2, 2] },
] as const;

/** Points d'un passage : ceux de l'émission, qui ne vont ni sous 2 mots ni au-delà de 9. */
export const pointsFor = (words: number, hint = false) =>
  (LEVELS.find((l) => words >= l.words[0])?.points ?? 10) / (hint ? 2 : 1);

/** Ancien calcul : 10 points par mot, la moitié avec les initiales. */
const oldPoints = (words: number, hint = false) => (words * 10) / (hint ? 2 : 1);

/** Passe un record de l'ancien calcul aux points de l'émission. `wins` : les parties gagnées qu'on connaît encore. */
export function rescale(best: number, wins: { total: number; hint?: boolean }[]) {
  const now = Math.max(0, ...wins.map((p) => pointsFor(p.total, p.hint)));
  if (best <= Math.max(0, ...wins.map((p) => oldPoints(p.total, p.hint)))) return now;
  // Record plus ancien que l'historique : seul le nombre de points dit combien il y avait de mots.
  return Math.max(now, best % 10 ? pointsFor(best / 5, true) : pointsFor(best / 10));
}

export const euros = (n: number) => `${n.toLocaleString("fr-FR")} €`;
