import { normalize } from "./text.ts";

/** Chanson choisie dans la liste, avant de connaître sa vidéo. */
export type Wanted = { title: string; artist: string; video?: string; duration?: number; unsynced?: boolean };

export type Track = {
  id: number;
  trackName: string;
  artistName: string;
  duration: number | null;
  syncedLyrics: string | null;
};

/** « Artiste - Titre (Clip officiel) [HD] » → « Artiste Titre » */
export const cleanTitle = (title: string) =>
  title
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(
      /\b(clip|vid[ée]o|audio|officiel(le)?|official|music|lyrics?|paroles|karaok[ée]|remaster(ed|is[ée])?|HD|4K)(?![\p{L}])/giu,
      " ",
    )
    .replace(/[-–—|:"«»•]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Ne garde que les paroles horodatées. */
export const searchLyrics = (query: string) => search({ q: query });

async function search(params: Record<string, string>): Promise<Track[]> {
  const res = await fetch(`https://lrclib.net/api/search?${new URLSearchParams(params)}`);
  if (!res.ok) throw new Error(`LRCLIB a répondu ${res.status}`);
  const tracks: Track[] = await res.json();
  return tracks.filter((t) => t.syncedLyrics);
}

/** La version de durée la plus proche de la vidéo en premier : c'est la mieux calée. */
export const byDuration = (tracks: Track[], duration: number) => {
  const gap = (t: Track) => (duration ? Math.abs((t.duration ?? Infinity) - duration) : 0);
  return tracks.toSorted((a, b) => gap(a) - gap(b) || 0);
};

/** Paroles d'une chanson dont on connaît le titre et l'interprète. */
export async function findKnown({ title, artist, duration }: Wanted) {
  const plain = title.replace(/\([^)]*\)/g, " ").trim() || title;
  const lead = artist.split(/ feat\.? | & | et |, /i)[0];
  const fits = (t: Track) => !duration || Math.abs((t.duration ?? Infinity) - duration) <= 1;
  for (const query of [`${lead} ${plain}`, plain]) {
    const tracks = await searchLyrics(query);
    if (tracks.some(fits)) return { query, tracks };
    // LRCLIB ne donne que 20 réponses : la version de même durée que la vidéo est parfois dans une autre recherche.
    const others = await search({ track_name: plain, artist_name: lead }).catch(() => []);
    const all = [...new Map([...tracks, ...others].map((t) => [t.id, t])).values()];
    if (all.length) return { query, tracks: all };
  }
  return { query: `${lead} ${plain}`, tracks: [] };
}

/** « Artiste - Titre » se suffit ; sinon on ajoute le nom de la chaîne. */
export async function findLyrics(title: string, channel: string) {
  const query = cleanTitle(title);
  const artist = cleanTitle(channel.replace(/VEVO$| - Topic$/i, ""));
  const hasArtist = / [-–—] /.test(title) || normalize(query).includes(normalize(artist));
  const full = hasArtist ? query : `${artist} ${query}`;
  // « Titre | Archive INA » : dernier essai sans ce qui suit la barre.
  for (const q of new Set([full, query, cleanTitle(title.split("|")[0])])) {
    const tracks = q ? await searchLyrics(q) : [];
    if (tracks.length) return { query: q, tracks };
  }
  return { query, tracks: [] };
}
