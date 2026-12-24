import { normalize, type Line } from "./text";

type Token = { key: string; line: number; word: number };

/**
 * Découpe en morceaux comparables : « j'ai » vaut « j' ai » et « m'suis » vaut « me suis ».
 * « s'rai » devient « serai » si l'autre texte contient ce mot.
 */
const tokens = (texts: string[], other: string[]): Token[] => {
  const words = new Set(
    other
      .join(" ")
      .split(/[\s\-–]+/)
      .map(normalize),
  );
  return texts.flatMap((text, line) =>
    text.split(/\s+/).flatMap((w, word) => {
      const full = w.replace(/['’](?=[^aeiouyhàâéèêëîïôûœ\W])/gi, "e'");
      const whole = normalize(full);
      return (full !== w && words.has(whole) ? [whole] : full.split(/['’\-–]/).map(normalize))
        .filter(Boolean)
        .map((key) => ({ key, line, word }));
    }),
  );
};

/** Alignement mot à mot : pour chaque morceau de `b`, l'indice de son vis-à-vis dans `a`, ou -1. */
function pair(a: Token[], b: Token[]): number[] {
  const n = a.length;
  const m = b.length;
  const cost = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  // Remplacer un mot coûte moins qu'en ôter un et en ajouter un autre.
  const swap = (i: number, j: number) => cost[i - 1][j - 1] + (a[i - 1].key === b[j - 1].key ? 0 : 1.5);
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) cost[i][j] = Math.min(swap(i, j), cost[i - 1][j] + 1, cost[i][j - 1] + 1);
  const found = Array<number>(m).fill(-1);
  for (let i = n, j = m; i && j;)
    if (cost[i][j] === swap(i, j)) found[--j] = --i;
    else if (cost[i][j] === cost[i - 1][j] + 1) i--;
    else j--;
  return found;
}

/** En dessous, ce n'est sans doute pas la même version de la chanson. */
const MIN_MATCH = 0.6;

/**
 * Pose le texte de l'émission sur les temps des paroles synchronisées.
 * Une ligne sans équivalent garde son texte. Renvoie null si les deux textes se ressemblent trop peu.
 */
export function align(synced: Line[], show: string[]): Line[] | null {
  const texts = synced.map((l) => l.text);
  const a = tokens(texts, show);
  const b = tokens(show, texts);
  if (!a.length || !b.length) return null;
  const found = pair(a, b);
  const same = found.map((i, j) => i >= 0 && a[i].key === b[j].key);
  if (same.filter(Boolean).length < a.length * MIN_MATCH) return null;

  const lines = synced.map(() => ({ words: [] as string[], diff: new Set<number>(), same: 0, last: "" }));
  b.forEach((t, j) => {
    // Un mot qui diffère reste entre les mots reconnus de sa ligne, avant et après lui.
    const sure = (k: number) => same[k] && b[k].line === t.line;
    const before = found[b.findLastIndex((_, k) => k <= j && sure(k))];
    const after = found[b.findIndex((_, k) => k >= j && sure(k))];
    const from = a[before ?? after]?.line;
    const to = a[after ?? before]?.line;
    if (from === undefined) return;
    const current = Math.min(Math.max(a[found[j]]?.line ?? from, from), to);
    // Un mot facultatif que le disque ne chante pas n'est pas une différence.
    const written = show[t.line].split(/\s+/)[t.word];
    if (written.startsWith("(") && !same[j]) return;
    const line = lines[current];
    const id = `${t.line}:${t.word}`;
    if (line.last !== id) {
      // Un mot à cheval sur deux lignes reste entier sur la première.
      if (current && lines[current - 1].last === id) return;
      line.words.push(written.replace(/^\(/, ""));
      line.last = id;
    }
    if (same[j]) line.same++;
    else line.diff.add(line.words.length - 1);
  });

  return synced.map(({ t, text }, i) => {
    const size = a.filter((token) => token.line === i).length;
    const { words, diff, same } = lines[i];
    if (same < size / 2 || !size) return { t, text };
    const missing = same < size;
    return diff.size || missing
      ? { t, text: words.join(" "), diff: [...diff], lrc: text }
      : { t, text: words.join(" ") };
  });
}
