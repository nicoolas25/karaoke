import { LEVELS, type Level } from "./difficulty";
import type { Aim } from "./history";
import type { Moment, Passage } from "./game";
import type { Wanted } from "./lyrics";
import { TOPICS, type Topic } from "./rules";

/** Épreuves : quelques mots, « La même chanson » et « La finale ». */
export type Mode = "play" | "whole" | "final";
export type Step = "edit" | Mode;
/** Types de chanson, d'après les catégories du wiki (scripts/tags.mjs). */
export const TYPES = {
  rap: "Rap",
  rock: "Rock",
  comedie: "Comédie musicale",
  ecran: "Film, série, dessin animé",
  eurovision: "Eurovision",
  duo: "Duo ou trio",
  groupe: "Groupe",
  reprise: "Reprise",
  autres: "Autres",
};
export type SongType = keyof typeof TYPES;

/** Ordres de la liste, en plus des plus jouées d'abord. */
export const SORTS = {
  faciles: "Les plus faciles",
  difficiles: "Les plus difficiles",
  courtes: "Le moins de texte",
  longues: "Le plus de texte",
  lentes: "Les plus lentes",
  rapides: "Les plus rapides",
};
export type Sort = keyof typeof SORTS;

export type Filters = {
  list: "classic" | "same" | "mine";
  period: 0 | 1;
  query: string;
  /** Première année : 1980 pour les années 80. */
  decade?: number;
  type?: SongType;
  level?: Level | "inconnue";
  sort?: Sort;
};
export type Settings = { mode: Mode; size: number; moment: Moment; passage: Passage; short: boolean };
export type Target =
  | { view: "home" }
  | { view: "list"; filters: Filters }
  | { view: "find"; song: Wanted; from?: SongPage }
  /** Page de réglages ; celle des passages montre leur effet sur la chanson `id`. */
  | { view: "rules"; topic: Topic; id?: string }
  | { view: "key" }
  | { view: "review" }
  | { view: "stats" }
  | { view: "backup" }
  | { view: "more" }
  | { view: "display" }
  /** Match à plusieurs : le tableau, les chansons du thème `cell`, ou la chanson en cours. */
  | { view: "match"; singing?: boolean; cell?: number }
  | SongPage;
export type SongPage = {
  view: "song";
  id: string;
  wanted?: Wanted;
  /** Tirée au hasard : on peut en tirer une autre. */
  drawn?: boolean;
  /** Profondeur de la page d'où l'on vient (accueil ou liste). */
  origin: number;
  step?: Step;
  settings: Settings;
  /** Passage à revoir, ouvert depuis la révision du jour. */
  aim?: Aim;
};

export const DECADES = [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950, 1940, 1930];
export const FILTERS: Filters = { list: "classic", period: 0, query: "" };
export const SETTINGS: Settings = { mode: "play", size: 5, moment: "Au hasard", passage: "tous", short: false };

const LISTS = { classic: "classique", same: "meme-chanson", mine: "mes-chansons" };
const MODES = { play: "jeu", whole: "entiere", final: "finale" };
const STEPS = { edit: "calage", ...MODES };
const PAGES = {
  review: "revision",
  stats: "statistiques",
  backup: "sauvegarde",
  more: "plus",
  display: "affichage",
  match: "match",
  key: "cle-youtube",
};
const MOMENTS = { "Au hasard": "", Début: "debut", Milieu: "milieu", Fin: "fin" };
const PASSAGES = { tous: "", refrain: "refrain", couplet: "couplet", piege: "piege" };

const keyOf = <K extends string>(names: Record<K, string>, name: string | null) =>
  (Object.keys(names) as K[]).find((k) => name && names[k] === name);

const keyIn = <K extends string>(names: Record<K, unknown>, name: string) =>
  (Object.keys(names) as K[]).find((k) => k === name);

export const aimText = ({ line, from, size, hash }: Aim) => [line, from, size, hash].join(".");

/** Adresse d'un écran ; les valeurs par défaut n'y figurent pas. */
export function toUrl(page: Target): string {
  const query = new URLSearchParams();
  const put = (values: Record<string, string | number | false | undefined>) => {
    for (const [key, value] of Object.entries(values)) if (value) query.set(key, String(value));
  };
  const song = (s?: Wanted) => put({ titre: s?.title, artiste: s?.artist, duree: s?.duration });

  if (page.view === "list") {
    const { list, period, query: search, decade, type, level, sort } = page.filters;
    put({
      liste: LISTS[list],
      periode: period && "2ans",
      recherche: search,
      decennie: decade,
      type,
      difficulte: level,
      tri: sort,
    });
  }
  if (page.view === "find") {
    put({ ecran: "video" });
    song(page.song);
  }
  if (page.view === "rules") put({ ecran: "regles", sujet: page.topic !== "coupure" && page.topic, chanson: page.id });
  if (page.view in PAGES) put({ ecran: PAGES[page.view as keyof typeof PAGES] });
  if (page.view === "match") put({ tour: page.singing && "chanson" });
  if (page.view === "song") {
    const { mode, size, moment, passage, short } = page.settings;
    put({ chanson: page.id });
    song(page.wanted);
    put({
      ecran: page.step && STEPS[page.step],
      epreuve: mode !== SETTINGS.mode && MODES[mode],
      mots: size !== SETTINGS.size && size,
      moment: MOMENTS[moment],
      passage: PASSAGES[passage],
      intro: short && "courte",
      extrait: page.aim && aimText(page.aim),
    });
  }
  return query.size ? `?${query}` : "./";
}

/** Écran décrit par une adresse ouverte directement ; l'accueil si elle n'est pas valable. */
export function fromUrl(search: string): Target {
  const query = new URLSearchParams(search);
  const get = (key: string) => query.get(key) ?? "";
  const song: Wanted | undefined = query.has("titre")
    ? { title: get("titre"), artist: get("artiste"), duration: Number(get("duree")) || undefined }
    : undefined;

  const id = /^[\w-]{11}$/.test(get("chanson")) ? get("chanson") : undefined;
  if (get("ecran") === "regles") return { view: "rules", topic: keyIn(TOPICS, get("sujet")) ?? "coupure", id };
  const own = keyOf(PAGES, get("ecran"));
  if (own === "match") return { view: own, singing: get("tour") === "chanson" };
  if (own) return { view: own };
  if (id) {
    const [, line, from, words, hash] = get("extrait").match(/^(\d+)\.(\d+)\.(\d+)\.(\w+)$/) ?? [];
    const size = Number(get("mots"));
    return {
      view: "song",
      id,
      wanted: song,
      origin: -1,
      step: keyOf(STEPS, get("ecran")),
      settings: {
        mode: keyOf(MODES, get("epreuve")) ?? SETTINGS.mode,
        size: Number.isInteger(size) && size >= 1 && size <= 15 ? size : SETTINGS.size,
        moment: keyOf(MOMENTS, get("moment")) ?? SETTINGS.moment,
        passage: keyOf(PASSAGES, get("passage")) ?? SETTINGS.passage,
        short: get("intro") === "courte",
      },
      ...(hash && { aim: { line: Number(line), from: Number(from), size: Number(words), hash } }),
    };
  }
  if (get("ecran") === "video" && song) return { view: "find", song };
  const list = keyOf(LISTS, get("liste"));
  if (list)
    return {
      view: "list",
      filters: {
        list,
        period: get("periode") === "2ans" ? 1 : 0,
        query: get("recherche"),
        decade: DECADES.find((d) => String(d) === get("decennie")),
        type: keyIn(TYPES, get("type")),
        level: get("difficulte") === "inconnue" ? "inconnue" : keyIn(LEVELS, get("difficulte")),
        sort: keyIn(SORTS, get("tri")),
      },
    };
  return { view: "home" };
}
