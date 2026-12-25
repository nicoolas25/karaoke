import { loadEntries } from "./entries";
import { parseLrc } from "./game";
import { findKnown, type Track, type Wanted } from "./lyrics";
import { printOf, samePrint, type Print, type Song } from "./songs";
import type { Line } from "./text";
import { withShowLyrics } from "./wiki";

/** Retrouve exactement les paroles sur lesquelles un calage a été fait. */
async function findLines(song: Wanted, print: Print, track?: number): Promise<Line[] | null> {
  const fits = (lines: Line[]) => lines.length > 0 && samePrint(printOf(lines), print);
  if (track) {
    const res = await fetch(`https://lrclib.net/api/get/${track}`);
    const found: Track | null = res.ok ? await res.json() : null;
    const lines = parseLrc(found?.syncedLyrics ?? "");
    if (fits(lines)) return lines;
  }
  const { tracks } = await findKnown(song);
  return tracks.map((t) => parseLrc(t.syncedLyrics!)).find(fits) ?? null;
}

/** Rend ses paroles à une chanson qui ne les a plus. */
export async function withLines(song: Song): Promise<Song | null> {
  const lines = song.print && (await findLines(song, song.print, song.track));
  if (!lines) return null;
  const full = { ...song, lines, print: undefined };
  // Tout de suite, pour que le texte ne change pas en cours de partie. Wiki en panne : on réessaiera.
  return withShowLyrics(full).catch(() => full);
}

/** Chanson dont le site connaît déjà le calage. */
export async function fromSite(videoId: string, { title, artist }: Wanted): Promise<Song | null> {
  const { songs } = await loadEntries();
  const sync = songs.find((s) => s.title === title && s.artist === artist && s.video === videoId)?.sync;
  return sync ? withLines({ videoId, title, artist, best: 0, lines: [], ...sync }) : null;
}
