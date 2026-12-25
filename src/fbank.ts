/** Du son brut aux « images » que lit le modèle : 80 bandes de fréquences, 100 fois par seconde (fbank de Kaldi). */
export const RATE = 16000;
export const BANDS = 80;
const HOP = 160;
const SIZE = 400;
const FFT = 512;

const povey = Float32Array.from({ length: SIZE }, (_, i) => (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (SIZE - 1))) ** 0.85);
const mel = (f: number) => 1127 * Math.log(1 + f / 700);
const low = mel(20);
const width = (mel(7600) - low) / (BANDS + 1);
/** Poids de chaque fréquence dans chaque bande. */
const filters = Array.from({ length: BANDS }, (_, b) => {
  const weights: [number, number][] = [];
  for (let k = 0; k < FFT / 2; k++) {
    const x = (mel((k * RATE) / FFT) - low) / width - b;
    if (x > 0 && x < 2) weights.push([k, x <= 1 ? x : 2 - x]);
  }
  return weights;
});

/** Transformée de Fourier sur place. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= n; len *= 2)
    for (let i = 0; i < n; i += len)
      for (let k = 0; k < len / 2; k++) {
        const a = (-2 * Math.PI * k) / len;
        const p = i + k;
        const q = p + len / 2;
        const x = re[q] * Math.cos(a) - im[q] * Math.sin(a);
        const y = re[q] * Math.sin(a) + im[q] * Math.cos(a);
        re[q] = re[p] - x;
        im[q] = im[p] - y;
        re[p] += x;
        im[p] += y;
      }
}

/** Reçoit le son au fil de l'eau et rend les images complètes. */
export function framer() {
  // La première image déborde avant le début : on complète par un reflet.
  let rest: Float32Array | null = null;
  return (sound: Float32Array): Float32Array[] => {
    let all: Float32Array;
    if (rest) {
      all = new Float32Array(rest.length + sound.length);
      all.set(rest);
      all.set(sound, rest.length);
    } else {
      const before = (SIZE - HOP) / 2;
      all = new Float32Array(before + sound.length);
      all.set(sound, before);
      for (let i = 0; i < before; i++) all[before - 1 - i] = sound[i] ?? 0;
    }
    const frames: Float32Array[] = [];
    let at = 0;
    for (; at + SIZE <= all.length; at += HOP) frames.push(image(all.subarray(at, at + SIZE)));
    rest = all.slice(at);
    return frames;
  };
}

function image(piece: Float32Array) {
  const mean = piece.reduce((s, v) => s + v, 0) / SIZE;
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  for (let i = 0; i < SIZE; i++) re[i] = (piece[i] - mean - 0.97 * (piece[Math.max(0, i - 1)] - mean)) * povey[i];
  fft(re, im);
  return Float32Array.from(filters, (weights) =>
    Math.log(Math.max(1.1920929e-7, weights.reduce((s, [k, w]) => s + w * (re[k] ** 2 + im[k] ** 2), 0))),
  );
}
