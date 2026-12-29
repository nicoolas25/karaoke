import { useState } from "react";
import { aimAt } from "./aim";
import { Cut, type Answer } from "./Cut";
import { reviewGap, type Gap } from "./game";
import { NextIcon, RetryIcon, SettingsIcon } from "./icons";
import type { Ear } from "./listen";
import { FINAL, finalAims } from "./match";
import { euros } from "./points";
import type { Rules } from "./rules";
import type { Song } from "./songs";
import type { useYouTube } from "./youtube";

type Props = {
  song: Song;
  yt: ReturnType<typeof useYouTube>;
  rules: Rules;
  /** N'écouter que la fin de ce qui sépare deux passages. */
  short: boolean;
  tv: boolean;
  ear?: Ear;
  onResult: (gap: Gap, answer: Answer) => void;
  onBack: () => void;
};

/** La finale, seul : des passages de plus en plus longs dans la même chanson, jusqu'à la première erreur. */
export function FinalSong({ song, yt, rules, short, tv, ear, onResult, onBack }: Props) {
  const { lines, offset } = song;
  const [aims, setAims] = useState(() => finalAims(lines, rules));
  const [level, setLevel] = useState(0);
  const [won, setWon] = useState(false);
  const [hint, setHint] = useState(false);
  /** Change à chaque palier et à chaque nouvelle finale. */
  const [round, setRound] = useState(0);

  const gap = aims[level] && reviewGap(lines, aims[level]);
  if (!gap) return <p className="error">Cette chanson n'a pas assez de paroles pour une finale.</p>;
  const last = level > 0 ? reviewGap(lines, aims[level - 1]) : null;
  // La musique reprend sur le passage qu'on vient de trouver.
  const base = last ? last.t - 2 : -offset;
  const { gain } = FINAL[level];
  const over = level === aims.length - 1;
  const next = over ? null : reviewGap(lines, aims[level + 1]);

  const go = (next: number) => {
    setLevel(next);
    setWon(false);
    setRound(round + 1);
  };
  const restart = () => {
    setAims(finalAims(lines, rules));
    setHint(false);
    go(0);
  };
  return (
    <Cut
      key={round}
      song={song}
      yt={yt}
      gap={gap}
      next={next ?? undefined}
      from={short ? Math.max(base, gap.t - rules.intro) : base}
      lead={rules.lead}
      points={euros(gain)}
      hint={!hint}
      hintLabel="Initiales (une seule fois)"
      tv={tv}
      ear={ear}
      onResult={(answer) => {
        setWon(answer.won);
        onResult(gap, answer);
        if (answer.hint) setHint(true);
      }}
      title={({ won }) =>
        !won ? `Perdu au palier ${level + 1}.` : over ? `Finale réussie : ${euros(gain)} !` : `${euros(gain)} !`
      }
    >
      {won && !over && (
        <button className="main" onClick={() => go(level + 1)}>
          <NextIcon /> Palier suivant
        </button>
      )}
      {(!won || over) && (
        <button className="main" onClick={restart}>
          <RetryIcon /> Nouvelle finale
        </button>
      )}
      <button onClick={onBack}>
        <SettingsIcon /> Changer les réglages
      </button>
    </Cut>
  );
}
