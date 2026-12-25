import { normalize, toWords, type Line } from "./text";
import type { Aim } from "./history";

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

/** Retrouve un passage, même s'il a bougé parce que les paroles ont changé. */
export function locate(lines: Line[], { line, from, size, hash: wanted }: Aim) {
  const words = lines.flatMap((l, line) => toWords(l.text).map((text, from) => ({ text, line, from })));
  const at = (start: number) => {
    const chosen = words.slice(start, start + size);
    const texts = chosen.map((w) => w.text);
    if (chosen.length < size || hash(texts) !== wanted) return null;
    return { line: chosen[0].line, from: chosen[0].from, last: chosen[size - 1].line, words: texts };
  };
  const exact = at(words.findIndex((w) => w.line === line && w.from === from));
  if (exact) return exact;
  for (let i = 0; i < words.length; i++) {
    const found = at(i);
    if (found) return found;
  }
  return null;
}
