import { normalize, toWords, type Line } from "./text";

export type Kind = "refrain" | "couplet" | "piege";

const FILLERS = new Set(
  "la na nana lala da dam di doo dou pa pam ta tam oh o ho ah a ha eh he hey hé ouh ou ooh wo woh whoa wow yeah ye yé yo mmh mm hum hmm uh"
    .split(" ")
    .map(normalize),
);

/** « La la la », « oh oh oh » ou le même mot en boucle : rien à deviner. */
export function isFiller(words: string[]) {
  const norm = words.map(normalize);
  const meaningful = norm.filter((w) => !FILLERS.has(w));
  return meaningful.length < words.length / 2 || (words.length > 2 && new Set(norm).size <= words.length / 2);
}

/** Part de mots communs entre deux lignes, de 0 à 1. */
function similarity(a: string[], b: string[]) {
  if (!a.length || !b.length) return 0;
  const rest = [...b];
  const common = a.filter((w) => {
    const i = rest.indexOf(w);
    if (i >= 0) rest.splice(i, 1);
    return i >= 0;
  });
  return (2 * common.length) / (a.length + b.length);
}

/**
 * Nature de chaque ligne (null si vide) :
 * - refrain : fait partie d'au moins deux lignes de suite qui reviennent ailleurs ;
 * - piège : à sa place dans un passage répété, mais avec des mots jamais entendus ;
 * - couplet : le reste.
 */
export function analyse(lines: Line[]): (Kind | null)[] {
  const sung = lines.flatMap((l, i) => {
    const words = toWords(l.text).map(normalize);
    return words.length ? [{ i, words }] : [];
  });
  const kinds: (Kind | null)[] = lines.map(() => null);
  sung.forEach(({ i }) => (kinds[i] = "couplet"));
  const traps = new Set<number>();
  const n = sung.length;

  // Compare la chanson à elle-même, décalée de `shift` lignes.
  for (let shift = 1; shift < n; shift++) {
    const score = Array.from({ length: n - shift }, (_, k) => similarity(sung[k].words, sung[k + shift].words));
    const same = (k: number) => score[k] >= 0.75;
    for (let k = 0; k < score.length; k++) {
      const paired = same(k) && (same(k - 1) || same(k + 1));
      if (paired) {
        // Deux lignes identiques à la suite ne font pas un refrain.
        if (shift === 1) continue;
        kinds[sung[k].i] = "refrain";
        kinds[sung[k + shift].i] = "refrain";
        if (score[k] < 1) traps.add(sung[k + shift].i);
      } else if (shift > 1 && same(k - 1) && same(k + 1) && score[k] > 0) traps.add(sung[k + shift].i);
    }
  }
  const heard = new Set<string>();
  for (const { i, words } of sung) {
    const text = words.join(" ");
    if (traps.has(i) && !heard.has(text)) kinds[i] = "piege";
    heard.add(text);
  }
  return kinds;
}
