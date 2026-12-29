import { normalize, toChunks, toWords, type Line } from "./text";
import type { Aim, Play } from "./history";

/** Empreinte de quelques mots (FNV-1a) : elle les reconnaît sans les écrire. */
export function hash(words: string[]) {
  let h = 0x811c9dc5;
  for (const c of words.map(normalize).join(" ")) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(36);
}

export const aimAt = (line: number, from: number, words: string[]): Aim => ({
  line,
  from,
  size: words.length,
  hash: hash(words),
});

/** Ligne entière. */
export const aimLine = (lines: Line[], line: number) => aimAt(line, 0, toWords(lines[line].text));

/** Mots de la chanson ; `size` : nombre de mots d'aujourd'hui que chacun contient. */
type Placed = { text: string; line: number; from: number; size: number };

const now = (lines: Line[]): Placed[] =>
  lines.flatMap((l, line) => toWords(l.text).map((text, from) => ({ text, line, from, size: 1 })));

/** Avant le 29/12/2026, « s'amuser » comptait pour un seul mot : les empreintes d'alors se cherchent ainsi. */
const before = (lines: Line[]): Placed[] =>
  lines.flatMap((l, line) => {
    let from = 0;
    return toChunks(l.text).map((text) => {
      const size = toWords(text).length;
      from += size;
      return { text, line, from: from - size, size };
    });
  });

/** Retrouve un passage, même s'il a bougé parce que les paroles ou le compte des mots ont changé. */
export function locate(lines: Line[], { line, from, size, hash: wanted }: Aim) {
  for (const words of [now(lines), before(lines)]) {
    const found = words.flatMap((w, i) => {
      const chosen = words.slice(i, i + size);
      return chosen.length === size && hash(chosen.map((c) => c.text)) === wanted ? [chosen] : [];
    });
    // Le même texte peut revenir ailleurs : la place d'origine d'abord, puis sa ligne.
    const best =
      found.find(([w]) => w.line === line && w.from === from) ?? found.find(([w]) => w.line === line) ?? found[0];
    if (best) {
      const texts = best.flatMap((w) => toWords(w.text));
      return { line: best[0].line, from: best[0].from, last: best[size - 1].line, words: texts };
    }
  }
  return null;
}

/** Repasse au compte des mots d'aujourd'hui les passages déjà joués d'une chanson. Les scores ne changent pas. */
export function refresh(plays: Play[], song: string, lines: Line[]): Play[] {
  const update = (aim: Aim) => {
    const place = locate(lines, aim);
    return place ? aimAt(place.line, place.from, place.words) : aim;
  };
  return plays.map((p) => {
    if (p.song !== song) return p;
    if (p.aim) return { ...p, aim: update(p.aim) };
    return p.whole ? { ...p, whole: { ...p.whole, missed: p.whole.missed.map(update) } } : p;
  });
}
