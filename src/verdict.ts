import { startOf, type Gap } from "./game";
import { pace, sungLength, syllables } from "./rhythm";
import { locateWords, toWords, type Line } from "./text";

/** Après la dernière syllabe estimée, on n'attend pas plus longtemps la ligne suivante. */
const BREATH = 2;

/** Rang, dans la dernière ligne de la réponse, du premier mot qui la suit. */
const endOf = (lines: Line[], { line, from, words, spans }: Gap) =>
  from + words.length - lines.slice(line, line + spans - 1).reduce((n, l) => n + toWords(l.text).length, 0);

/** Instant où la ligne `i` a fini d'être chantée. */
const sungBy = (lines: Line[], i: number) =>
  Math.min(lines[i + 1]?.t ?? Infinity, lines[i].t + sungLength(lines, i, pace(lines)) + BREATH);

/** Instant où le chanteur a fini de donner la réponse, en secondes dans les paroles. */
export function verdictAt(lines: Line[], gap: Gap): number {
  const last = gap.line + gap.spans - 1;
  const { t, text } = lines[last];
  const end = endOf(lines, gap);
  const sung = sungLength(lines, last, pace(lines));
  // Il reste des mots dans la ligne : leur instant est estimé, comme celui de la coupure.
  if (locateWords(text)[end]) return t + (sung * syllables(startOf(text, end))) / syllables(text);
  return sungBy(lines, last);
}

/** Pour un calage imprécis, on s'arrête si possible autant de secondes avant le trou suivant. */
const MARGIN = 1.5;

/** Où arrêter la chanson après la réponse : une phrase plus loin au plus, et toujours avant le trou suivant. */
export function stopBefore(lines: Line[], gap: Gap, next: Gap, lead: number): number {
  const answered = verdictAt(lines, gap);
  const last = gap.line + gap.spans - 1;
  const rest = locateWords(lines[last].text)[endOf(lines, gap)];
  const phrase = rest ? last : lines.findIndex((l, i) => i > last && l.text);
  // Pas de phrase tout de suite après : on n'attend pas la fin d'un passage instrumental.
  const near = phrase >= 0 && lines[phrase].t < answered + BREATH;
  const room = next.t - answered;
  return Math.min(
    near ? sungBy(lines, phrase) - 0.3 : answered + 1,
    next.t - Math.max(lead, Math.min(MARGIN, room / 2)),
  );
}
