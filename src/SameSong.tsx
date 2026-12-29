import { useEffect, useState } from "react";
import { Karaoke } from "./Bars";
import { CloseIcon, OkIcon, UndoIcon } from "./icons";
import type { Hole } from "./match";
import { pace, sungLength } from "./rhythm";
import type { Song } from "./songs";
import { joinWords } from "./text";
import type { useYouTube } from "./youtube";

type Props = {
  song: Song;
  holes: Hole[];
  yt: ReturnType<typeof useYouTube>;
  player: string;
  /** Mots à trouver pour passer en tête ; null pour le premier à chanter. */
  goal: number | null;
  /** Des mots cachés ont été dévoilés. */
  onSeen: () => void;
  onDone: (words: number) => void;
};

/** « La même chanson » : on chante sans s'arrêter, des mots manquent, et la première erreur met fin au tour. */
export function SameSong({ song, holes, yt, player, goal, onSeen, onDone }: Props) {
  const { lines, offset } = song;
  const rate = pace(lines);
  const [stopped, setStopped] = useState(false);
  /** Rang du premier mot raté, parmi tous les mots cachés. */
  const [wrong, setWrong] = useState<number>();
  // Après un retour au début, YouTube renvoie un instant l'ancienne position.
  const [armed, setArmed] = useState(false);
  const time = armed ? yt.time - offset : 0;
  // Le débit est estimé : on laisse de la marge pour ne pas souffler la réponse.
  const end = ({ line }: Hole) =>
    lines[line].t + Math.min(sungLength(lines, line, rate) * 1.6, (lines[line + 1]?.t ?? Infinity) - lines[line].t);
  const passed = holes.filter((h) => end(h) <= time);
  const begun = holes.filter((h) => lines[h.line].t <= time);
  const count = (list: Hole[]) => list.reduce((sum, h) => sum + h.words.length, 0);

  useEffect(() => {
    yt.player.current?.seekTo(0, true);
    yt.player.current?.playVideo();
    return () => yt.player.current?.pauseVideo();
  }, []);
  useEffect(() => {
    if (yt.playing && yt.time - offset < lines[holes[0].line].t) setArmed(true);
  }, [yt.playing, yt.time]);
  useEffect(() => {
    if (passed.length || stopped) onSeen();
  }, [passed.length > 0, stopped]);
  useEffect(() => {
    if (passed.length === holes.length) setStopped(true);
  }, [passed.length]);

  const stop = () => {
    yt.player.current?.pauseVideo();
    // L'erreur est le plus souvent dans la dernière ligne commencée.
    setWrong(count(begun.slice(0, -1)));
    setStopped(true);
  };

  if (stopped) {
    const all = count(begun);
    const words = Math.min(wrong ?? all, all);
    let rank = 0;
    return (
      <section className="lyrics">
        <h2 role="status">
          {player} : {words} {words > 1 ? "mots" : "mot"}
        </h2>
        {begun.length > 0 && <p>Touchez le premier mot raté : les mots d'avant comptent un point chacun.</p>}
        <ol className="sync same-words">
          {begun.map((h) => (
            <li key={h.line}>
              {h.words.map((w) => {
                const at = rank++;
                return (
                  <button key={at} className={at < words ? "good" : "bad"} onClick={() => setWrong(at)}>
                    {w}
                  </button>
                );
              })}
            </li>
          ))}
        </ol>
        <div className="row">
          {words < all && (
            <button onClick={() => setWrong(undefined)}>
              <UndoIcon /> Aucune erreur
            </button>
          )}
          <button className="main" onClick={() => onDone(words)}>
            <OkIcon /> Valider
          </button>
        </div>
      </section>
    );
  }

  const done = count(passed);
  return (
    <section className="lyrics same">
      <div className="theme">
        {player}
        <b>{done}</b>
      </div>
      <Karaoke
        lines={lines}
        time={time}
        hiddenFrom={(i) => holes.find((h) => h.line === i && !passed.includes(h))?.from}
      />
      <p>
        {goal !== null
          ? done >= goal
            ? "Objectif atteint, sauf erreur !"
            : `Encore ${goal - done} mots pour passer en tête.`
          : `${count(holes)} mots à trouver dans toute la chanson.`}
      </p>
      <div className="row">
        <button className="main" onClick={stop}>
          <CloseIcon /> Erreur, on arrête
        </button>
      </div>
      {passed.length > 0 && (
        <p>
          Il fallait chanter : <strong>{joinWords(passed.at(-1)!.words)}</strong>
        </p>
      )}
    </section>
  );
}
