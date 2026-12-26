import { plain, sounds, swap } from "./follow";
import { normalize, toWords } from "./text";

/** Morceau de texte entendu, et son instant en secondes. */
export type Piece = { text: string; t: number };

/** Assemble les morceaux en mots, chacun avec l'instant où il commence. */
export function spoken(pieces: Piece[]): Piece[] {
  const words: Piece[] = [];
  let open = false;
  for (const { text, t } of pieces)
    for (const part of text.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s/.test(part)) open = false;
      else if (open) words.at(-1)!.text += part;
      else {
        words.push({ text: part, t });
        open = true;
      }
    }
  return words.filter((w) => toWords(w.text).length);
}

const key = (text: string) => plain(text).map(sounds).join("");

/** Un mot commencé plus tôt que cela avant l'arrêt de la musique n'est pas une réponse. */
const EARLY = 0.8;

/**
 * Mots chantés à la place du trou. `before` : paroles qui le précèdent ; `stop` : arrêt de la musique.
 * La frontière est là où les paroles connues finissent d'être entendues, de préférence près de l'arrêt.
 * La bonne réponse n'est volontairement pas demandée : elle ne doit pas influencer ce qui est entendu.
 */
export function sungAfter(before: string[], heard: Piece[], stop: number): string[] {
  const a = before.slice(-12).map(key).join("");
  // Meilleure ressemblance entre la fin de `a` et ce qui a été entendu jusque-là.
  let row = new Float32Array(a.length + 1);
  let best = { score: -Infinity, from: 0 };
  const consider = (from: number) => {
    const t = heard[from]?.t ?? Infinity;
    if (t < stop - EARLY) return;
    const away = Number.isFinite(t) ? Math.min(3, Math.abs(t - stop)) : 3;
    const score = row[a.length] - 2 * away;
    if (score > best.score) best = { score, from };
  };
  consider(0);
  heard.forEach(({ text }, i) => {
    for (const sound of key(text)) {
      const next = new Float32Array(row.length);
      for (let k = 1; k < row.length; k++)
        next[k] = Math.max(0, row[k - 1] + 1 - 1.5 * swap(a[k - 1], sound), row[k] - 0.7, next[k - 1] - 0.7);
      row = next;
    }
    consider(i + 1);
  });
  return heard.slice(best.from).map((w) => w.text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""));
}

/** « j'voulais » : un seul mot dans les paroles, deux à l'oreille. */
const SHORT = /^(\p{L}{1,2}['’])+(?=[^aeiouyhàâéèêëîïôûœ])/iu;
const LONG = /^([jmtsdlnc]|qu)[ea]$/i;

/** Réunit « je voulais » en « j'voulais » là où les paroles comptent un seul mot, sans regarder lequel. */
export function pack(sung: string[], expected: string[]): string[] {
  const rest = [...sung];
  return expected.flatMap((wanted) => {
    const word = rest.shift();
    if (word === undefined) return [];
    const short = word.match(LONG)?.[1];
    return [short && rest.length && SHORT.test(wanted) ? `${short}'${rest.shift()}` : word];
  });
}

/** Prononciation d'un mot : « chanté » et « chanter » se valent, « le » et « les » non. */
const said = (word: string) =>
  word
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "")
    .replace(/^(ai|es|est|et)$/, "é")
    .replace(/^([cdlmst])es$/, "$1é")
    .replace(/(?<=..)(er|ez|és|ée|ées|ai|ais|ait|aient)$/, "é")
    .replace(/(?<=[aeiouyàâéèêîôû].*)(es|e|ent)$/, "")
    .replace(/(?<=..)[sxtd]+$/, "");

/** Écrit comme dans les paroles un mot qui se prononce pareil : à l'oral, l'orthographe ne compte pas. */
export const spell = (sung: string[], expected: string[]) =>
  sung.map((w, i) => {
    const wanted = expected[i];
    return wanted && normalize(w) !== normalize(wanted) && said(w) === said(wanted) ? wanted : w;
  });
