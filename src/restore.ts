import { loadEntries, type Entry } from "./entries";
import { parseLrc } from "./game";
import { byDuration, doubtful, findKnown, fits, type Track, type Wanted } from "./lyrics";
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

/** Remplace des paroles au minutage faux ; null s'il n'y a rien à corriger. Leur calage ne valait rien : il est oublié. */
export async function mend(song: Song, duration = 0): Promise<Song | null> {
  // Une vraie chanson dépasse la moitié de sa vidéo : seul indice qui justifie de vérifier.
  if (!duration || song.pasted || !song.lines.length || song.lines.at(-1)!.t > duration * 0.6) return null;
  const { tracks } = await findKnown({ ...song, duration });
  const stamp = (t: number) => `[${Math.floor(t / 60)}:${(t % 60).toFixed(2)}]`;
  const syncedLyrics = song.lines.map((l) => stamp(l.t) + (l.lrc ?? l.text)).join("\n");
  const own: Track = { id: 0, trackName: "", artistName: "", duration, syncedLyrics };
  if (!doubtful([own, ...tracks.filter((t) => t.id !== song.track)]).has(own)) return null;
  const [track] = byDuration(tracks, duration);
  if (!fits(track, tracks, duration)) return null;
  const { videoId, title, artist, best } = song;
  const next: Song = { videoId, title, artist, best, offset: 0, lines: parseLrc(track.syncedLyrics!), track: track.id };
  return withShowLyrics(next).catch(() => next);
}

/** Chanson de la liste prête à chanter sans calage à la main ; null si ses paroles ne vont pas avec la vidéo. */
export async function prepare(entry: Entry, owned?: Song): Promise<Song | null> {
  if (owned?.lines.length) {
    const song = (await mend(owned, entry.duration).catch(() => null)) ?? owned;
    return song.cut === undefined ? withShowLyrics(song).catch(() => song) : song;
  }
  const known = owned ? await withLines(owned) : await fromSite(entry.video!, entry);
  if (known) return known;
  const { title, artist, video, duration = 0 } = entry;
  const { tracks } = await findKnown(entry);
  const [track] = byDuration(tracks, duration);
  if (!fits(track, tracks, duration)) return null;
  const song = {
    videoId: video!,
    title,
    artist,
    best: 0,
    offset: 0,
    lines: parseLrc(track.syncedLyrics!),
    track: track.id,
  };
  return withShowLyrics(song).catch(() => song);
}

/** Chanson dont le site connaît déjà le calage. */
export async function fromSite(videoId: string, { title, artist }: Wanted): Promise<Song | null> {
  const { songs } = await loadEntries();
  const sync = songs.find((s) => s.title === title && s.artist === artist && s.video === videoId)?.sync;
  return sync ? withLines({ videoId, title, artist, best: 0, lines: [], ...sync }) : null;
}
