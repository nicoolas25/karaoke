import { align } from "./align";
import type { Song } from "./songs";
import { normalize, toWords } from "./text";

const WIKI = "https://n-oubliez-pas-les-paroles.fandom.com/fr";

export const wikiUrl = (page: string) => `${WIKI}/wiki/${encodeURIComponent(page.replaceAll(" ", "_"))}`;

const repeat = <T>(items: T[], times: number) => Array.from({ length: times }, () => items).flat();
const TIMES = /\(\s*(?:x\s*(\d)|(\d)\s*(?:x|fois))\s*\)/i;
const times = (s: string) => Number(s.match(TIMES)?.slice(1).find(Boolean) ?? 1);

/**
 * Lignes de la section « Paroles » d'une page du wiki.
 * Les mots entre parenthèses, facultatifs dans l'émission, commencent tous par « ( ».
 */
export function parseWiki(source: string): string[] {
  let text = source.match(/^==\s*Paroles[^=\n]*==\s*$([\s\S]*?)(?=^==[^=]|(?![\s\S]))/im)?.[1] ?? "";
  text = text
    .replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->|<gallery[\s\S]*?<\/gallery>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  for (let before = ""; before !== text;) text = (before = text).replace(/\{\{[^{}]*\}\}/g, "");
  text = text
    .replace(/\[\[(?:Fichier|File|Image|Catégorie):(?:\[\[[^\]]*\]\]|[^\]])*\]\]/gi, "")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/'{2,}/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\(([^()]*)\)/g, (all, words: string) =>
      TIMES.test(all) ? all : words.trim().replace(/(^|\s+)(?=\S)/g, "$1("),
    );

  let next = 1;
  // Deux retours à la ligne séparent les vers, davantage séparent les paragraphes.
  return text.split(/\n(?:[ \t]*\n){2,}/).flatMap((block) => {
    const rows = block.split("\n").filter((l) => l.trim() && !/^\s*[={|]/.test(l));
    // « (x 2) » seul en tête : tout le paragraphe est répété, parfois après des lignes vides.
    let count = next;
    next = 1;
    if (rows[0] && !rows[0].replace(TIMES, "").trim()) {
      count = times(rows.shift()!);
      if (!rows.length) next = count;
    }
    const lines = rows.flatMap((row) => {
      const line = row
        .replace(TIMES, "")
        .replace(/[:*#)]/g, " ")
        .trim();
      return normalize(line) ? repeat([line], times(row)) : [];
    });
    return repeat(lines, count);
  });
}

/** Passages demandés dans l'émission : lignes datées de la section « Trous », sauf la « même chanson ». */
export function parseAsked(source: string): string[] {
  const text = source.match(/^==\s*Trous\s*==\s*$([\s\S]*?)(?=^==[^=]|(?![\s\S]))/im)?.[1] ?? "";
  let counted = false;
  const found = text.split("\n").flatMap((row) => {
    if (/^\s*=/.test(row)) counted = /\d\s*(points|€)/i.test(row);
    if (!counted || !/^\s*\*.*\(\d\d\/\d\d\/\d{4}/.test(row)) return [];
    const words = toWords(row.replace(/<[^>]*>|\([^)]*\)|\[[^\]]*\]|'{2,}|\*/g, " "));
    return [words.map(normalize).join(" ")];
  });
  return [...new Set(found)];
}

/** Page du wiki d'une chanson, d'après la liste de l'émission. */
async function findPage({ title, artist }: Song): Promise<string | null> {
  const { songs }: { songs: { title: string; artist: string; page?: string }[] } = await (
    await fetch("catalogue.json")
  ).json();
  const singer = normalize(artist);
  const entry = songs.find((s) => {
    const other = normalize(s.artist);
    return normalize(s.title) === normalize(title) && (singer.includes(other) || other.includes(singer));
  });
  return entry ? (entry.page ?? entry.title) : null;
}

/** Remplace le texte par celui de l'émission quand le wiki l'a et qu'il se cale sur les temps. */
export async function withShowLyrics(song: Song): Promise<Song> {
  const page = await findPage(song);
  if (!page) return { ...song, wiki: null, asked: [] };
  const params = new URLSearchParams({
    action: "query",
    prop: "revisions",
    rvprop: "content",
    rvslots: "main",
    titles: page,
    redirects: "1",
    format: "json",
    formatversion: "2",
    origin: "*",
  });
  const res = await fetch(`${WIKI}/api.php?${params}`);
  if (!res.ok) throw new Error(`Le wiki a répondu ${res.status}`);
  const source: string = (await res.json()).query.pages[0].revisions?.[0].slots.main.content ?? "";
  const synced = song.lines.map(({ t, text, lrc }) => ({ t, text: lrc ?? text }));
  const lines = align(synced, parseWiki(source));
  const asked = parseAsked(source);
  return lines ? { ...song, asked, lines, wiki: page } : { ...song, asked, lines: synced, wiki: null };
}
