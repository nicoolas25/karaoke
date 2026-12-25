import type { Entry } from "./entries";
import { won, type Aim, type Play } from "./history";
import { keyOf } from "./songs";

/** Jours avant de revoir un passage, selon sa boîte (méthode de Leitner). */
export const BOXES = [1, 3, 7, 14, 30];

export type Item = {
  song: string;
  video: string;
  aim: Aim;
  /** Boîte, de 0 (raté) à 4 (bien su). */
  box: number;
  /** Jour où le revoir. */
  due: number;
  last: number;
  fails: number;
};

/** Numéro du jour, à l'heure locale. */
export const dayOf = (date: number) => Math.floor((date - new Date(date).getTimezoneOffset() * 60000) / 864e5);

/**
 * Range chaque passage joué dans une boîte, en relisant l'historique :
 * raté, il revient dans la première ; réussi le jour prévu, il monte d'une boîte ; réussi avec les initiales, il y reste.
 */
export function schedule(plays: Play[], today: number) {
  const items = new Map<string, Item>();
  let reviewed = 0;
  const note = (play: Play, aim: Aim, result: "won" | "helped" | "lost") => {
    const day = dayOf(play.date);
    const id = `${play.song}|${aim.size}|${aim.hash}`;
    const old = items.get(id);
    if (old && old.due <= day && day === today) reviewed++;
    // Revu trop tôt et réussi : cela ne prouve rien de plus, on garde le rendez-vous.
    if (old && old.due > day && result !== "lost") return items.set(id, { ...old, last: day });
    const box = result === "lost" ? 0 : result === "helped" ? (old?.box ?? 0) : Math.min((old?.box ?? 0) + 1, 4);
    const fails = (old?.fails ?? 0) + (result === "lost" ? 1 : 0);
    items.set(id, { song: play.song, video: play.video, aim, box, due: day + BOXES[box], last: day, fails });
  };
  for (const play of plays.toSorted((a, b) => a.date - b.date)) {
    if (play.aim) note(play, play.aim, !won(play) ? "lost" : play.hint ? "helped" : "won");
    if (!play.whole) continue;
    const { from, to, missed } = play.whole;
    for (const aim of missed) note(play, aim, "lost");
    // Les passages déjà connus de cette chanson, chantés juste.
    const wrong = new Set(missed.map((m) => m.line));
    for (const { song, aim } of [...items.values()])
      if (song === play.song && aim.line >= from && aim.line <= to && !wrong.has(aim.line)) note(play, aim, "won");
  }
  return { items: [...items.values()], reviewed };
}

/** Révision du jour : les passages à revoir, les moins sus d'abord, puis des chansons jamais jouées. */
export function plan(plays: Play[], songs: Entry[], { count, fresh }: { count: number; fresh: number }, now: number) {
  const today = dayOf(now);
  const { items, reviewed } = schedule(plays, today);
  const all = items.filter((i) => i.due <= today).sort((a, b) => a.box - b.box || a.due - b.due || b.fails - a.fails);
  const first = new Map<string, number>();
  for (const p of plays) first.set(p.song, Math.min(first.get(p.song) ?? Infinity, dayOf(p.date)));
  const started = [...first.values()].filter((d) => d === today).length;
  const recent = (s: Entry) => s.classic[1] + s.same[1];
  return {
    items,
    reviewed,
    /** Passages en attente, au-delà de la limite du jour. */
    waiting: all.length,
    due: all.slice(0, Math.max(0, count - reviewed)),
    fresh: songs
      .filter((s) => s.video && !s.unsynced && !first.has(keyOf(s)))
      .sort((a, b) => recent(b) - recent(a))
      .slice(0, Math.max(0, fresh - started)),
  };
}
