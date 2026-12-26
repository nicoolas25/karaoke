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

/** Temps entre deux lignes qui se suivent, d'après leur texte. */
function rhythm(track: Track) {
  const lines = track
    .syncedLyrics!.split("\n")
    .flatMap((row) => {
      const text = normalize(row.replace(/\[[^\]]*\]|<[^>]*>/g, ""));
      return [...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)].map((m) => ({
        t: Number(m[1]) * 60 + Number(m[2]),
        text,
      }));
    })
    .filter((l) => l.text)
    .sort((a, b) => a.t - b.t);
  return new Map(lines.slice(1).map((l, i) => [`${lines[i].text}|${l.text}`, l.t - lines[i].t]));
}

/** Deux fiches chantent-elles au même rythme ? undefined si leurs textes sont trop différents pour le dire. */
function agree(a: Map<string, number>, b: Map<string, number>) {
  const gaps = [...a].flatMap(([key, gap]) => (b.has(key) ? [Math.abs(gap - b.get(key)!)] : []));
  return gaps.length < 5 ? undefined : gaps.filter((g) => g < 0.7).length >= gaps.length / 2;
}

/** Les lignes de `a` sont-elles tassées par rapport à celles de `b` ? */
function crushed(a: Map<string, number>, b: Map<string, number>) {
  const common = [...a.keys()].filter((key) => b.has(key));
  const total = (m: Map<string, number>) => common.reduce((sum, key) => sum + m.get(key)!, 0);
  return total(a) < total(b) * 0.7;
}

/**
 * Fiches au minutage douteux : d'autres se confirment entre elles et la contredisent, alors qu'aucune ne la confirme
 * ou que ses lignes sont tassées pour une même durée (une fiche fausse peut exister en plusieurs copies).
 */
export function doubtful(tracks: Track[]): Set<Track> {
  const rhythms = tracks.map(rhythm);
  const confirmed = rhythms.map((a, i) => rhythms.some((b, k) => k !== i && agree(a, b)));
  const near = (a: Track, b: Track) => Math.abs((a.duration ?? Infinity) - (b.duration ?? 0)) <= MAX_GAP;
  const isDoubtful = (track: Track, i: number) =>
    rhythms.some(
      (b, k) =>
        confirmed[k] &&
        agree(rhythms[i], b) === false &&
        (!confirmed[i] || (near(track, tracks[k]) && crushed(rhythms[i], b))),
    );
  return new Set(tracks.filter(isDoubtful));
}

/** Écart accepté, en secondes, entre la vidéo et ses paroles. */
export const MAX_GAP = 4;

/** La version de durée la plus proche de la vidéo en premier : c'est la mieux calée, sauf si son minutage est douteux. */
export const byDuration = (tracks: Track[], duration: number) => {
  const bad = doubtful(tracks);
  const gap = (t: Track) =>
    (duration ? Math.abs((t.duration ?? Infinity) - duration) : 0) + (bad.has(t) ? MAX_GAP + 1 : 0);
  return tracks.toSorted((a, b) => gap(a) - gap(b) || 0);
};

/** Paroles qu'on peut croire calées sur la vidéo sans les vérifier. */
export const fits = (track: Track | undefined, tracks: Track[], duration: number, max = MAX_GAP) =>
  !!track?.duration && !!duration && Math.abs(track.duration - duration) <= max && !doubtful(tracks).has(track);

/** Paroles d'une chanson dont on connaît le titre et l'interprète. */
export async function findKnown({ title, artist, duration }: Wanted) {
  const plain = title.replace(/\([^)]*\)/g, " ").trim() || title;
  const lead = artist.split(/ feat\.? | & | et |, /i)[0];
  for (const query of [`${lead} ${plain}`, plain]) {
    const tracks = await searchLyrics(query);
    if (tracks.length && (!duration || tracks.some((t) => fits(t, tracks, duration, 1)))) return { query, tracks };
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
