/** Durée d'une mesure du volume, en secondes. */
export const STEP = 0.05;

/** Volume du son, mesure par mesure. */
export function volumes(samples: Float32Array, rate: number) {
  const size = Math.round(rate * STEP);
  return Array.from({ length: Math.floor(samples.length / size) }, (_, i) => {
    let sum = 0;
    for (let k = i * size; k < (i + 1) * size; k++) sum += samples[k] ** 2;
    return Math.sqrt(sum / size);
  });
}

/** Mesures où l'on entend la voix. */
function voices(levels: number[]) {
  const loud = levels.toSorted((a, b) => a - b)[Math.floor(levels.length * 0.9)] ?? 0;
  return levels.flatMap((v, i) => (v > loud * 0.15 ? [i] : []));
}

/** Temps de chant en secondes : une hésitation ne compte pas plus d'une seconde. */
export const sungTime = (levels: number[]) =>
  voices(levels).reduce((sum, at, k, all) => sum + (k ? Math.min((at - all[k - 1]) * STEP, 1) : STEP), 0);

/**
 * Début probable de chaque ligne, en secondes, d'après sa longueur (`sizes`, en syllabes).
 * Les silences ne comptent pas, et une ligne commence de préférence juste après l'un d'eux.
 */
export function lineStarts(levels: number[], sizes: number[]): number[] {
  const voiced = voices(levels);
  if (!voiced.length) return sizes.map(() => 0);
  // Reprises après au moins un quart de seconde de silence.
  const entries = voiced.flatMap((at, k) => (k === 0 || at - voiced[k - 1] > 0.25 / STEP ? [k] : []));
  const total = sizes.reduce((sum, n) => sum + n, 0);
  let before = 0;
  return sizes.map((size) => {
    const guess = Math.floor((before / total) * voiced.length);
    before += size;
    const near = entries.reduce((a, b) => (Math.abs(b - guess) < Math.abs(a - guess) ? b : a));
    return voiced[Math.abs(near - guess) * STEP <= 1.5 ? near : guess] * STEP;
  });
}
