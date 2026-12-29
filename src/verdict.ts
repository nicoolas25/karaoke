import { startOf, type Gap } from "./game";
import { pace, sungLength, syllables } from "./rhythm";
import { locateWords, toWords, type Line } from "./text";

/** Après la dernière syllabe estimée, on n'attend pas plus longtemps la ligne suivante. */
const BREATH = 2;

/** Instant où le chanteur a fini de donner la réponse, en secondes dans les paroles. */
export function verdictAt(lines: Line[], gap: Gap): number {
  const last = gap.line + gap.spans - 1;
  const { t, text } = lines[last];
  const before = lines.slice(gap.line, last).reduce((n, l) => n + toWords(l.text).length, 0);
  const end = gap.from + gap.words.length - before;
  const sung = sungLength(lines, last, pace(lines));
  // Il reste des mots dans la ligne : leur instant est estimé, comme celui de la coupure.
  if (locateWords(text)[end]) return t + (sung * syllables(startOf(text, end))) / syllables(text);
  return Math.min(lines[last + 1]?.t ?? Infinity, t + sung + BREATH);
}
