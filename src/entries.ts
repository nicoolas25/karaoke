import type { Stats } from "./difficulty";
import type { Wanted } from "./lyrics";
import type { Print } from "./songs";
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
};
export type Data = { updated: string; songs: Entry[] };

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
