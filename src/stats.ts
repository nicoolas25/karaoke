import { level, LEVELS } from "./difficulty";
import type { Entry } from "./entries";
import { won, type Play } from "./history";
import { dayOf } from "./review";
import { keyOf } from "./songs";
import { DECADES, TYPES, type Filters } from "./url";

export type Rate = {
  name: string;
  won: number;
  total: number;
  /** De quoi s'entraîner dessus : un filtre de la liste, ou un nombre de mots. */
  filter?: Partial<Filters>;
  size?: number;
};

const SIZES = [
  [1, 3],
  [4, 6],
  [7, 10],
  [11, 15],
];
const KINDS = { couplet: "Couplet", refrain: "Refrain", piege: "Piège" };
/** En dessous, un taux ne veut pas dire grand-chose. */
export const ENOUGH = 5;

/** Taux de réussite par décennie, genre, etc. ; seules les parties à trous comptent. */
export function rates(plays: Play[], entries: Entry[]): { title: string; rows: Rate[] }[] {
  const songs = new Map(entries.map((e) => [keyOf(e), e]));
  const games = plays.filter((p) => p.aim).map((p) => ({ ...p, entry: songs.get(p.song) }));
  type Game = (typeof games)[number];
  const rate = (name: string, fits: (g: Game) => unknown, how: Partial<Rate>): Rate => {
    const some = games.filter(fits);
    return { name, won: some.filter(won).length, total: some.length, ...how };
  };
  const levels = Object.entries(LEVELS) as [keyof typeof LEVELS, string][];
  const types = Object.entries(TYPES) as [keyof typeof TYPES, string][];
  return [
    {
      title: "Par décennie",
      rows: DECADES.map((d) => rate(`Années ${d}`, (g) => g.entry?.decade === d, { filter: { decade: d } })),
    },
    {
      title: "Par genre",
      rows: types.map(([t, name]) => {
        const fits = (g: Game) => g.entry && (t === "autres" ? !g.entry.types : g.entry.types?.includes(t));
        return rate(name, fits, { filter: { type: t } });
      }),
    },
    {
      title: "Par difficulté",
      rows: levels.map(([l, name]) =>
        rate(name, (g) => g.entry?.stats && level(g.entry.stats) === l, { filter: { level: l } }),
      ),
    },
    {
      title: "Par nombre de mots",
      rows: SIZES.map(([from, to]) =>
        rate(`${from} à ${to} mots`, (g) => g.total >= from && g.total <= to, { size: Math.round((from + to) / 2) }),
      ),
    },
    {
      title: "Par passage",
      rows: Object.entries(KINDS).map(([k, name]) => rate(name, (g) => g.kind === k, {})),
    },
  ].map(({ title, rows }) => ({ title, rows: rows.filter((r) => r.total) }));
}

/** Points faibles : les groupes assez joués et nettement sous la moyenne, les pires d'abord. */
export function weak(groups: { rows: Rate[] }[], average: number): Rate[] {
  return groups
    .flatMap((g) => g.rows)
    .filter((r) => (r.filter || r.size) && r.total >= ENOUGH && r.won / r.total < average - 0.05)
    .sort((a, b) => a.won / a.total - b.won / b.total)
    .slice(0, 3);
}

/** Réussite par semaine, du lundi au dimanche ; les semaines sans partie restent vides. */
export function weekly(plays: Play[], now: number, count = 12): Rate[] {
  // Le jour 0 était un jeudi.
  const weekOf = (date: number) => Math.floor((dayOf(date) + 3) / 7);
  const last = weekOf(now);
  return Array.from({ length: count }, (_, i) => {
    const week = last - count + 1 + i;
    const games = plays.filter((p) => p.aim && weekOf(p.date) === week);
    const monday = new Date((week * 7 - 3) * 864e5);
    const name = monday.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
    return { name, won: games.filter(won).length, total: games.length };
  });
}
