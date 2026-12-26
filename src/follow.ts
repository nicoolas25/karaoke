/** Écriture grossière des sons du français : « c'est haut » et « ces eaux » donnent la même chose. */
const RULES: [RegExp, string][] = (
  [
    ["(?<=[aeiouy].*)ent$", ""],
    ["eaux?|aux?", "o"],
    ["ph", "f"],
    ["qu|q", "k"],
    ["gu(?=[eiy])", "G"],
    ["ch", "S"],
    ["gn", "N"],
    ["ge(?=[ao])|g(?=[eiy])", "j"],
    ["G", "g"],
    ["ss|c(?=[eiy])", "s"],
    ["c", "k"],
    ["oin", "w1"],
    ["oi", "wa"],
    ["ou", "u"],
    ["ien(?![aeiouynm])", "i1"],
    ["(ain|ein|aim|[iuy][nm])(?![aeiouynm])", "1"],
    ["[ae][nm](?![aeiouynm])", "2"],
    ["o[nm](?![aeiouynm])", "3"],
    ["^es$|^est$|aient$|ai[ts]?|ei|e[rzt]$", "E"],
    ["oeu|eu", "e"],
    ["y", "i"],
    ["h", ""],
    ["z", "s"],
    ["(?<=.)[dtpsxk]+$", ""],
    ["(?<=..)es?$", ""],
    ["x", "ks"],
    ["e", "E"],
    ["(.)\\1+", "$1"],
  ] as const
).map(([from, to]) => [new RegExp(from, "g"), to]);

const VOWELS = "aEiou123";
const CLOSE = ["pb", "td", "kg", "fv", "sS", "Sj", "sj", "mn", "nN", "lr", "wu"];

export const sounds = (word: string) =>
  RULES.reduce((w, [from, to]) => w.replace(from, to), word);

/** Mots sans accents ; l'apostrophe sépare. */
export const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

export const swap = (a: string, b: string) => {
  if (a === b) return 0;
  const vowels = +VOWELS.includes(a) + +VOWELS.includes(b);
  if (vowels === 2) return 0.6;
  if (CLOSE.includes(a + b) || CLOSE.includes(b + a)) return 0.4;
  return vowels ? 1.3 : 1;
};
/** Un son entendu en trop coûte un peu moins qu'un son attendu qui manque. */
const EXTRA = 0.7;

export type Verdict = "attente" | "bon" | "écart" | "flou";
export type Word = { text: string; sure: boolean };
export type Followed = { verdict: Verdict; words: Word[]; heard: string };

/**
 * Compare tout ce qui a été entendu aux paroles attendues, son par son.
 * « écart » : autre chose a été entendu ; « flou » : trop peu entendu pour juger.
 */
export function follow(lines: string[], heardText: string, over = false): Followed[] {
  const expected = lines.map((line) =>
    line
      .split(/\s+/)
      .filter(Boolean)
      .map((text) => ({ text, key: plain(text).map(sounds).join("") })),
  );
  const a = expected.flat().map((w) => w.key).join("");
  const heard = plain(heardText).map((text) => ({ text, key: sounds(text) }));
  const b = heard.map((w) => w.key).join("");
  /** Mot entendu auquel appartient chaque son. */
  const owner = heard.flatMap((w, i) => [...w.key].map(() => i));

  const n = a.length;
  const m = b.length;
  const row = m + 1;
  const cost = new Float32Array((n + 1) * row);
  for (let i = 1; i <= n; i++) cost[i * row] = i;
  for (let j = 1; j <= m; j++) cost[j] = j * EXTRA;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      cost[i * row + j] = Math.min(
        cost[(i - 1) * row + j - 1] + swap(a[i - 1], b[j - 1]),
        cost[(i - 1) * row + j] + 1,
        cost[i * row + j - 1] + EXTRA,
      );
  // La suite n'est pas encore chantée : on s'arrête là où les deux textes se rejoignent le mieux.
  let end = n;
  if (!over) for (let i = 0; i < n; i++) if (cost[i * row + m] < cost[end * row + m]) end = i;

  const miss = new Float32Array(n).fill(1);
  /** Nombre de sons entendus avant chaque son attendu. */
  const before = new Int32Array(n + 1).fill(m);
  for (let i = end, j = m; i > 0; ) {
    const here = cost[i * row + j];
    if (j && Math.abs(here - cost[i * row + j - 1] - EXTRA) < 1e-3) j--;
    else {
      const both = j > 0 && Math.abs(here - cost[(i - 1) * row + j - 1] - swap(a[i - 1], b[j - 1])) < 1e-3;
      i--;
      if (both) miss[i] = Math.min(1, swap(a[i], b[--j]));
      before[i] = j;
    }
  }

  let at = 0;
  return expected.map((words) => {
    const start = at;
    const sure = words.map(({ key }) => {
      const from = at;
      at += key.length;
      return miss.slice(from, at).reduce((s, v) => s + v, 0) <= key.length * 0.45;
    });
    const size = at - start;
    const [from, to] = [before[start], before[at]];
    const text = [...new Set(owner.slice(from, to))].map((i) => heard[i].text).join(" ");
    const good = 1 - miss.slice(start, at).reduce((s, v) => s + v, 0) / (size || 1);
    // Une ligne n'est jugée qu'une fois la suivante entamée.
    const waiting = !over && at + 4 > end;
    const verdict = waiting ? "attente" : good >= 0.6 || !size ? "bon" : to - from >= size * 0.6 ? "écart" : "flou";
    return { verdict, words: words.map((w, i) => ({ text: w.text, sure: sure[i] })), heard: text };
  });
}
