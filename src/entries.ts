import type { Stats } from "./difficulty";
import type { Wanted } from "./lyrics";
import { keyOf, type Print, type Song } from "./songs";
import type { SongType } from "./url";

/** Chanson de l'émission. Passages dans chaque liste : [depuis toujours, depuis 2 ans]. */
export type Entry = Wanted & {
  classic: [number, number];
  same: [number, number];
  /** Page du wiki, quand son titre diffère de celui de la chanson. */
  page?: string;
  decade?: number;
  types?: SongType[];
  stats?: Stats;
  /** Calage fait à la main, livré avec le site. */
  sync?: { offset: number; track?: number; print: Print };
  /** La vidéo dure autant que les paroles, à une seconde près. */
  exact?: boolean;
};
export type Data = {
  /** Dernière lecture réussie du wiki. */
  imported: string;
  /** Émission la plus récente de la liste, et une chanson chantée ce jour-là. */
  updated: string;
  last?: string;
  songs: Entry[];
};
/** Thèmes proposés dans l'émission, et leurs paires de chansons (« titre|artiste »). */
export type Themes = [name: string, pairs: [string, string][]][];

let data: Promise<Data> | undefined;

/** Liste des chansons de l'émission, lue une fois par visite. */
export const loadEntries = (): Promise<Data> =>
  // Le navigateur garde les fichiers 10 minutes : on vérifie que la liste va bien avec cette version du code.
  (data ??= fetch("catalogue.json", { cache: "no-cache" })
    .then((r) => r.json())
    .catch((e) => {
      data = undefined;
      throw e;
    }));

let themes: Promise<Themes> | undefined;

/** Thèmes de l'émission ; lus seulement pour un match. */
export const loadThemes = (): Promise<Themes> =>
  (themes ??= Promise.all([loadEntries(), fetch("themes.json", { cache: "no-cache" }).then((r) => r.json())])
    // Dans le fichier, une chanson est son rang dans la liste.
    .then(([{ songs }, file]) =>
      Object.entries(file as Record<string, [number, number][]>).map(([name, pairs]): Themes[number] => [
        name,
        pairs.map(([a, b]) => [keyOf(songs[a]), keyOf(songs[b])]),
      ]),
    )
    .catch((e) => {
      themes = undefined;
      throw e;
    }));

/** Chansons jouables tout de suite, avec leur vidéo. */
export const ready = (entries: Entry[], songs: Song[]): Entry[] => {
  const own = new Map(songs.map((s) => [keyOf(s), s.videoId]));
  return entries.flatMap((e) => {
    const video = own.get(keyOf(e)) ?? (e.unsynced ? undefined : e.video);
    return video ? [{ ...e, video }] : [];
  });
};
