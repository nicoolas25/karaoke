import type { Entry, Themes } from "./entries";
import { candidates, type Candidate, pickGap, type Gap } from "./game";
import { aimAt } from "./aim";
import type { Aim } from "./history";
import { LEVELS } from "./points";
import type { Rules } from "./rules";
import { keyOf } from "./songs";
import { isFiller } from "./structure";
import { isElision, normalize, toWords, type Line } from "./text";

/** Paliers de la finale. */
export const FINAL = [
  { gain: 1000, words: [2, 3] },
  { gain: 2000, words: [3, 5] },
  { gain: 5000, words: [6, 8] },
  { gain: 10000, words: [9, 12] },
  { gain: 20000, words: [13, 18] },
] as const;

export const MAX_PLAYERS = 6;

/** Thème proposé : deux chansons (« titre|artiste »), une seule sera chantée. */
export type Cell = { points: number; theme: string; songs: [string, string]; taken?: boolean };
export type Turn = { player: number; theme: string; song: string; points: number; won: boolean };

export type Match = {
  /** Date du début, qui identifie le match. */
  date: number;
  /** Dans l'ordre de passage. */
  players: string[];
  songsEach: number;
  known: boolean;
  /** Joueur dont les tours comptent dans les progrès. */
  me?: number;
  /** Un tableau commun à deux joueurs, comme dans l'émission ; sinon un par joueur. */
  boards: Cell[][];
  turns: Turn[];
  /** Début déjà entendu ou vu de la chanson en cours : la coupure tombe à partir de cette ligne. */
  seen?: { song: string; line: number };
  /** Thème ouvert : ses deux chansons sont connues, on ne peut plus en changer. */
  opened?: number;
  /** Chansons impossibles à jouer. */
  broken?: string[];
  /** Chanson choisie, pas encore chantée. */
  pending?: { cell: number; song: string; aim?: Aim };
  same: {
    song: string;
    /** Mots trouvés par joueur ; null tant qu'il n'a pas chanté. */
    scores: (number | null)[];
    /** Mots à chanter de mémoire, connus une fois les paroles chargées. */
    total?: number;
    /** Première ligne à chanter de mémoire, fixée par le premier à chanter. */
    from?: number;
  };
  /** Finale du vainqueur ; absente si on n'en veut pas. */
  final?: {
    songs: [string, string];
    song?: string;
    player?: number;
    aims?: Aim[];
    /** Paliers franchis. */
    level: number;
    /** Initiales déjà demandées. */
    hint?: boolean;
    /** Somme gagnée, une fois la finale terminée. */
    gain?: number;
  };
};

/** Match terminé, tel qu'on le garde. */
export type Result = {
  date: number;
  players: string[];
  /** Points des thèmes, puis mots de la même chanson. */
  scores: number[];
  words: number[];
  /** Plusieurs en cas d'égalité. */
  winners: number[];
  turns: Turn[];
  same: string;
  final?: { player: number; song: string; gain: number };
};

type Random = () => number;
const pick = <T>(list: T[], random: Random) => list[Math.floor(random() * list.length)];
const between = ([min, max]: readonly [number, number], random: Random) => min + Math.floor(random() * (max - min + 1));
export function shuffle<T>(list: T[], random: Random = Math.random): T[] {
  const mixed = [...list];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

/** Chansons jouables sans rien préparer. Les plus connues : les plus chantées dans l'émission. */
export function playable(entries: Entry[], known: boolean) {
  const ready = entries.filter((e) => e.video && !e.unsynced && e.stats);
  const played = (e: Entry) => e.classic[0] + e.same[0];
  return known ? ready.toSorted((a, b) => played(b) - played(a)).slice(0, 800) : ready;
}

const isDecade = (theme: string) => theme.startsWith("Années ");

/** Cinq thèmes déjà proposés dans l'émission, chacun avec ses deux chansons ; l'un d'eux est une décennie. */
function makeBoard(pool: Entry[], themes: Themes, used: Set<string>, random: Random): Cell[] {
  const names = new Set<string>();
  const free = new Set(pool.map(keyOf).filter((key) => !used.has(key)));
  const find = (decade: boolean): Omit<Cell, "points"> => {
    const list = themes.filter(([name]) => isDecade(name) === decade && !names.has(name));
    for (let i = 0; list.length && i < 500; i++) {
      const [theme, pairs] = pick(list, random);
      const fits = pairs.filter((songs) => songs.every((s) => free.has(s)));
      if (fits.length) return { theme, songs: shuffle(pick(fits, random), random) as [string, string] };
    }
    const [a, b] = shuffle([...free], random);
    return { theme: `Surprise ${names.size + 1}`, songs: [a, b] };
  };
  const place = Math.floor(random() * LEVELS.length);
  return LEVELS.map(({ points }, i) => {
    const cell = find(i === place);
    names.add(cell.theme);
    for (const song of cell.songs) {
      free.delete(song);
      used.add(song);
    }
    return { points, ...cell };
  });
}

type Options = { players: string[]; songsEach: number; known: boolean; final: boolean; themes: Themes };

/** Prépare un match. `recent` : chansons des derniers matchs, à éviter. */
export function newMatch(
  entries: Entry[],
  options: Options,
  recent: string[] = [],
  random: Random = Math.random,
): Match {
  const { players, songsEach, known, final, themes } = options;
  const pool = playable(entries, known);
  const used = new Set(recent);
  const shared = players.length === 2 && songsEach <= 2;
  const boards = Array.from({ length: shared ? 1 : players.length }, () => makeBoard(pool, themes, used, random));
  const free = () => {
    const left = pool.filter((e) => !used.has(keyOf(e)));
    // La même chanson vient de celles que l'émission a choisies pour cette manche.
    return left.length ? left : pool;
  };
  const same = free().filter((e) => e.same[0] > 0);
  const take = (list: Entry[]) => {
    const key = keyOf(pick(list, random));
    used.add(key);
    return key;
  };
  return {
    date: Date.now(),
    players,
    songsEach,
    known,
    boards,
    turns: [],
    same: { song: take(same.length ? same : free()), scores: players.map(() => null) },
    ...(final && { final: { songs: [take(free()), take(free())], level: 0 } }),
  };
}

/** Le dernier vainqueur commence, comme le Maestro ; sinon on tire au sort. */
export function startOrder(players: string[], past: Result[], random: Random = Math.random) {
  const mixed = shuffle(players, random);
  const last = past
    .toSorted((a, b) => b.date - a.date)
    .find((r) => r.winners.some((w) => players.includes(r.players[w])));
  const champion = last && last.winners.map((w) => last.players[w]).find((name) => players.includes(name));
  return champion ? [champion, ...mixed.filter((p) => p !== champion)] : mixed;
}

export type Phase = "themes" | "same" | "over" | "final" | "end";

export const pointsOf = (m: Match) =>
  m.players.map((_, p) => m.turns.reduce((sum, t) => sum + (t.player === p ? t.points : 0), 0));
export const totals = (m: Match) => pointsOf(m).map((n, p) => n + (m.same.scores[p] ?? 0));

export function winners(m: Match) {
  const all = totals(m);
  const best = Math.max(...all);
  return all.flatMap((n, p) => (n === best ? [p] : []));
}

/** À qui de chanter la même chanson : du mieux classé au moins bien, les autres s'isolent. */
export function sameOrder(m: Match) {
  const points = pointsOf(m);
  return m.players.map((_, p) => p).sort((a, b) => points[b] - points[a]);
}

export function phaseOf(m: Match): Phase {
  if (m.turns.length < m.players.length * m.songsEach) return "themes";
  if (m.same.scores.includes(null)) return "same";
  if (!m.final || m.final.gain !== undefined) return "end";
  return m.final.song ? "final" : "over";
}

export const playerOf = (m: Match): number => {
  const phase = phaseOf(m);
  if (phase === "themes") return m.turns.length % m.players.length;
  if (phase === "same") return sameOrder(m).find((p) => m.same.scores[p] === null)!;
  return m.final?.player ?? winners(m)[0];
};
export const boardOf = (m: Match) => (m.boards.length > 1 ? playerOf(m) : 0);

/** Mots à trouver dans la même chanson pour passer en tête. */
export function toBeat(m: Match, player: number) {
  const points = pointsOf(m);
  const done = m.players.flatMap((_, p) => (m.same.scores[p] === null ? [] : [points[p] + m.same.scores[p]!]));
  return done.length ? Math.max(0, Math.max(...done) - points[player] + 1) : null;
}

export const openTheme = (m: Match, cell: number): Match => ({ ...m, opened: m.opened ?? cell });
export const chooseSong = ({ opened, ...m }: Match, song: string): Match => ({
  ...m,
  pending: { cell: opened!, song },
});

export function endTurn(m: Match, won: boolean): Match {
  const { pending, ...rest } = m;
  if (!pending) return m;
  const b = boardOf(m);
  const { points, theme } = m.boards[b][pending.cell];
  const turn = { player: playerOf(m), theme, song: pending.song, points: won ? points : 0, won };
  const boards = m.boards.map((cells, i) =>
    i === b ? cells.map((c, k) => (k === pending.cell ? { ...c, taken: true } : c)) : cells,
  );
  return { ...rest, boards, turns: [...m.turns, turn] };
}

/** Note la même chanson ; ceux qui ne peuvent plus rattraper la tête ne chantent pas. */
export function endSame(m: Match, player: number, words: number): Match {
  const scores = m.same.scores.map((s, p) => (p === player ? words : s));
  let next = { ...m, same: { ...m.same, scores } };
  for (const p of sameOrder(next))
    if (next.same.scores[p] === null && toBeat(next, p)! > (m.same.total ?? Infinity) + 1)
      next = { ...next, same: { ...next.same, scores: next.same.scores.map((s, i) => (i === p ? 0 : s)) } };
  return next;
}

export function endLevel(m: Match, won: boolean, hint: boolean): Match {
  const final = m.final!;
  const level = final.level + (won ? 1 : 0);
  const last = level === (final.aims?.length ?? FINAL.length);
  const gain = !won ? 0 : last ? FINAL[level - 1].gain : undefined;
  return { ...m, final: { ...final, level, hint: final.hint || hint, gain } };
}
/** S'arrêter et garder la somme du dernier palier franchi. */
export const stopFinal = (m: Match): Match => ({
  ...m,
  final: { ...m.final!, gain: m.final!.level ? FINAL[m.final!.level - 1].gain : 0 },
});

/** Remplace une chanson dont la vidéo ou les paroles ne marchent pas : par l'autre de la paire, sinon au hasard. */
export function swapSong(match: Match, entries: Entry[], song: string, random: Random = Math.random): Match {
  const m = { ...match, broken: [...(match.broken ?? []), song] };
  const other = (pair: [string, string]) => pair.find((s) => !m.broken.includes(s));
  if (m.pending?.song === song) {
    const spare = other(m.boards[boardOf(m)][m.pending.cell].songs);
    if (spare) return { ...m, pending: { cell: m.pending.cell, song: spare } };
  }
  if (m.final?.song === song) {
    const spare = other(m.final.songs);
    if (spare) return { ...m, final: { ...m.final, song: spare, aims: undefined, level: 0 } };
  }
  const used = new Set([
    ...m.broken,
    ...m.boards.flat().flatMap((c) => c.songs),
    m.same.song,
    ...(m.final?.songs ?? []),
  ]);
  const free = playable(entries, m.known).filter((e) => !used.has(keyOf(e)));
  const same = free.filter((e) => e.same[0] > 0);
  const next = keyOf(pick(song === m.same.song && same.length ? same : free, random));
  const swap = (pair: [string, string]) => pair.map((s) => (s === song ? next : s)) as [string, string];
  return {
    ...m,
    boards: m.boards.map((cells) => cells.map((c) => ({ ...c, songs: swap(c.songs) }))),
    pending: m.pending && (m.pending.song === song ? { cell: m.pending.cell, song: next } : m.pending),
    // Une chanson déjà chantée par un joueur doit rester la même pour les autres.
    same:
      song === m.same.song && m.same.scores.every((s) => s === null)
        ? { ...m.same, song: next, total: undefined }
        : m.same,
    final: m.final && {
      ...m.final,
      songs: swap(m.final.songs),
      ...(m.final.song === song && { song: next, aims: undefined, level: 0 }),
    },
  };
}

export const toResult = (m: Match): Result => ({
  date: m.date,
  players: m.players,
  scores: pointsOf(m),
  words: m.same.scores.map((s) => s ?? 0),
  winners: winners(m),
  turns: m.turns,
  same: m.same.song,
  ...(m.final?.song && {
    final: { player: playerOf(m), song: m.final.song, gain: m.final.gain ?? 0 },
  }),
});

/** Lignes chantées, hors silences. */
export const sungLines = (lines: Line[]) => lines.flatMap((l, i) => (toWords(l.text).length ? [i] : []));

/** Premières lignes chantées, montrées pour caler : jamais de mots cachés dedans. */
export const INTRO = 4;

/** Première ligne où une coupure est permise dans la chanson `song`. `cut` : celle de l'émission, si on la connaît. */
export const openLine = (m: Match, song: string, lines: Line[], cut = -1) =>
  Math.max(cut < 0 ? (sungLines(lines)[INTRO] ?? 0) : cut, m.seen?.song === song ? m.seen.line : 0);

/** Note ce qui a été entendu ou vu d'une chanson, pour que la coupure tombe après. */
export const markSeen = (m: Match, song: string, line: number): Match => ({
  ...m,
  seen: { song, line: Math.max(line, m.seen?.song === song ? m.seen.line : 0) },
});

/** Coupure d'un thème, à partir de la ligne `open` : de la bonne longueur si la chanson le permet, sinon la plus proche. */
export function themeGap(
  lines: Line[],
  points: number,
  asked: string[] | undefined,
  rules: Rules,
  open = 0,
  random: Random = Math.random,
): Gap | null {
  const range = LEVELS.find((l) => l.points === points)!.words;
  const wanted = between(range, random);
  const sizes = Array.from({ length: 12 }, (_, i) => i + 1).sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted));
  // Les passages plus courts ou plus longs que le palier fausseraient la partie.
  const skip = (line: number) => Math.max(rules.skipped, sungLines(lines).filter((i) => i < line).length);
  const intro = sungLines(lines)[INTRO] ?? 0;
  // Faute de place après `open`, on revient avant, mais pas sur le passage qu'on vient de voir.
  for (const [from, played] of [
    [open, new Set<number>()],
    [intro, new Set([open - 1])],
  ] as const) {
    const fixed = { ...rules, askedMargin: 0, replay: false, skipped: skip(from) };
    for (const loose of [fixed, { ...fixed, heard: 100, lineEnd: false, startZone: 0, endZone: 100 }])
      for (const size of sizes) {
        const gap = pickGap(lines, size, "Au hasard", "tous", { asked, rules: loose, played, random });
        if (gap) return gap;
      }
  }
  return null;
}

/**
 * Passages de la finale, de plus en plus longs, répartis dans la chanson à partir de la ligne `open`. Chacun évite
 * d'abord les mots déjà chantés, quitte à tomber un peu plus tôt. `kept` : paliers déjà tirés, à garder.
 */
export function finalAims(
  lines: Line[],
  rules: Rules,
  open = 0,
  kept: Aim[] = [],
  random: Random = Math.random,
): Aim[] {
  const strict = { ...rules, askedShare: 0, askedMargin: 0, startZone: 0, endZone: 100, heard: 100 };
  const loose = { ...strict, lineEnd: false };
  const known = new Map<string, Candidate[]>();
  const all = (size: number, r: Rules) => {
    const key = `${size} ${r.lineEnd}`;
    if (!known.has(key)) known.set(key, candidates(lines, size, "Au hasard", "tous", { rules: r }));
    return known.get(key)!;
  };
  /** Un passage du palier `k` dans la première des zones `[début, fin[` qui en a un, avec le moins de mots déjà chantés. */
  const find = (k: number, zones: [number, number][]) => {
    const { words } = FINAL[k];
    const wanted = between(words, random);
    const sizes = Array.from({ length: words[1] - words[0] + 1 }, (_, i) => words[0] + i).sort(
      (a, b) => Math.abs(a - wanted) - Math.abs(b - wanted),
    );
    const pools = (r: Rules) => sizes.map((size) => all(size, r));
    const search = (pools: Candidate[][], heard: number) => {
      for (const [from, to] of zones)
        for (const pool of pools) {
          const found = pool.filter((c) => c.line >= from && c.last < to && c.heard <= heard);
          if (found.length) return pick(found, random);
        }
    };
    const good = pools(strict);
    for (const heard of [0, 0.25, rules.heard / 100]) {
      const found = search(good, heard);
      if (found) return found;
    }
    return search(pools(loose), 1);
  };

  const top = FINAL.length - 1;
  const middle = (open + lines.length) / 2;
  const draw = (longest: Candidate | undefined) => {
    const end = longest?.line ?? lines.length;
    const aims = [...kept];
    let after = open;
    for (let k = kept.length; k <= top; k++) {
      const zone = (i: number) => open + ((end - open) * (i - kept.length)) / (top - kept.length);
      const found =
        k < top
          ? find(k, [
              [Math.max(after, zone(k)), zone(k + 1)],
              [after, zone(k + 1)],
              [after, end],
            ])
          : (longest ?? find(k, [[after, end]]));
      if (!found) break;
      aims.push(aimAt(found.line, found.from, found.words));
      after = found.last + 1;
    }
    return aims;
  };
  // Le plus long est le plus dur à placer : on commence par lui, et les autres se partagent ce qui précède.
  let best: Aim[] = [];
  for (let k = 0; k < 6 && best.length <= top; k++) {
    // Faute de place avant lui, on finit par placer les paliers dans l'ordre.
    const longest =
      k < 5
        ? find(top, [
            [middle, lines.length],
            [open, lines.length],
          ])
        : undefined;
    const aims = draw(longest);
    if (aims.length > best.length) best = aims;
  }
  return best;
}

const RUNNING = "match";
const PAST = "matchs";
const read = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};
export const loadMatch = () => read(RUNNING) as Match | null;
export const saveMatch = (m: Match | null) =>
  m ? localStorage.setItem(RUNNING, JSON.stringify(m)) : localStorage.removeItem(RUNNING);

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.length < 300;

/** Ne garde que les matchs valables. */
export function readResults(saved: unknown): Result[] {
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((r): Result[] => {
    const n = Array.isArray(r?.players) ? r.players.length : 0;
    const list = (v: unknown, fits: (x: unknown) => boolean): boolean =>
      Array.isArray(v) && v.length === n && v.every(fits);
    const isPlayer = (p: unknown) => isNumber(p) && Number.isInteger(p) && p >= 0 && p < n;
    if (n < 1 || !isNumber(r.date) || !isText(r.same) || !list(r.players, isText)) return [];
    if (!list(r.scores, isNumber) || !list(r.words, isNumber)) return [];
    if (!Array.isArray(r.winners) || !r.winners.length || !r.winners.every(isPlayer) || !Array.isArray(r.turns))
      return [];
    const turns = r.turns.filter(
      (t: any) => t && isPlayer(t.player) && isText(t.theme) && isText(t.song) && isNumber(t.points),
    );
    const f = r.final;
    const final = f && isPlayer(f.player) && isText(f.song) && isNumber(f.gain);
    return [
      {
        date: r.date,
        players: r.players,
        scores: r.scores,
        words: r.words,
        winners: r.winners,
        turns: turns.map(({ player, theme, song, points, won }: Turn) => ({
          player,
          theme,
          song,
          points,
          won: won === true,
        })),
        same: r.same,
        ...(final && { final: { player: f.player, song: f.song, gain: f.gain } }),
      },
    ];
  });
}
export const loadResults = () => readResults(read(PAST));
export const saveResults = (list: Result[]) => localStorage.setItem(PAST, JSON.stringify(list));

export const mergeResults = (own: Result[], other: Result[]) => [
  ...own,
  ...other.filter((r) => !own.some((o) => o.date === r.date)),
];

/** Bilan de chaque joueur, les plus titrés d'abord. */
export function ranking(results: Result[]) {
  const players = new Map<
    string,
    { name: string; matches: number; wins: number; songs: number; right: number; gain: number }
  >();
  for (const r of results)
    r.players.forEach((name, p) => {
      const key = normalize(name) || name;
      const line = players.get(key) ?? { name, matches: 0, wins: 0, songs: 0, right: 0, gain: 0 };
      const turns = r.turns.filter((t) => t.player === p);
      players.set(key, {
        name: line.name,
        matches: line.matches + 1,
        wins: line.wins + (r.winners.includes(p) ? 1 : 0),
        songs: line.songs + turns.length,
        right: line.right + turns.filter((t) => t.won).length,
        gain: line.gain + (r.final?.player === p ? r.final.gain : 0),
      });
    });
  return [...players.values()].sort((a, b) => b.wins - a.wins || b.gain - a.gain || a.matches - b.matches);
}
