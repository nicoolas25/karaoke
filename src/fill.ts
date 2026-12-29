import { plain, sounds, swap } from "./follow";
import { isElision, sameWord, toWords } from "./text";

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
  return words.flatMap(({ text, t }) => toWords(text).map((word) => ({ text: word, t })));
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
  const a = before.slice(-15).map(key).join("");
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
  return heard.slice(best.from).map(({ text }) => {
    const word = text.replace(/^[^\p{L}\p{N}]+/u, "");
    return isElision(word) ? word : word.replace(/[^\p{L}\p{N}]+$/u, "");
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

/** Garde le bon nombre de mots, et écrit comme dans les paroles ceux qui se prononcent pareil : « je » pour « j' ». */
export const spell = (sung: string[], expected: string[]) =>
  sung.slice(0, expected.length).map((w, i) => {
    const wanted = expected[i];
    return wanted && (sameWord(w, wanted) || said(w) === said(wanted)) ? wanted : w;
  });
