import { useEffect, useRef, useState } from "react";
import { aimLine } from "./aim";
import { Karaoke, Words } from "./Bars";
import type { Play } from "./history";
import { pace, sungLength } from "./rhythm";
import type { Song } from "./songs";
import { toWords, type Line } from "./text";
import type { useYouTube } from "./youtube";

const isSung = (l: Line) => toWords(l.text).length > 0;
export const canSingAll = (lines: Line[], shown: number) => lines.filter(isSung).length > shown;

type Props = {
  song: Song;
  /** Lignes affichées avant de tout cacher. */ shown: number;
  yt: ReturnType<typeof useYouTube>;
  onPlay: (play: Omit<Play, "song" | "video">) => void;
  onBack: () => void;
};

/** Toute la chanson de mémoire : chaque ligne cachée se révèle une fois chantée, on touche celles qu'on a ratées. */
export function WholeSong({ song, shown, yt, onPlay, onBack }: Props) {
  const { lines, offset } = song;
  const rate = pace(lines);
  const hidden = lines.flatMap((l, i) => (isSung(l) ? [i] : [])).slice(shown);
  const start = lines[hidden[0]].t;
  // Le débit est estimé : on laisse de la marge pour ne pas souffler la réponse.
  const end = (i: number) =>
    lines[i].t + Math.min(sungLength(lines, i, rate) * 1.6, (lines[i + 1]?.t ?? Infinity) - lines[i].t);

  const [missed, setMissed] = useState(new Set<number>());
  const [secret, setSecret] = useState(false);
  const [done, setDone] = useState(false);
  // Après un retour au début, YouTube renvoie un instant l'ancienne position.
  const [armed, setArmed] = useState(false);
  const time = armed ? yt.time - offset : 0;
  const heard = hidden.filter((i) => end(i) <= time);

  const play = () => {
    setMissed(new Set());
    setDone(false);
    setArmed(false);
    yt.player.current?.seekTo(0, true);
    yt.player.current?.playVideo();
  };
  useEffect(play, [yt.ready]);
  useEffect(() => () => yt.player.current?.pauseVideo(), []);
  useEffect(() => {
    if (yt.playing && yt.time - offset < start) setArmed(true);
  }, [yt.playing, yt.time]);
  useEffect(() => {
    if (heard.length === hidden.length) setDone(true);
  }, [heard.length]);

  // Le bilan s'enregistre à la fin, puis se corrige à chaque ligne touchée.
  const date = useRef(0);
  useEffect(() => {
    if (!done) date.current = 0;
    if (!done || !heard.length) return;
    date.current ||= Date.now();
    const wrong = heard.filter((i) => missed.has(i));
    onPlay({
      date: date.current,
      right: heard.length - wrong.length,
      total: heard.length,
      whole: { from: heard[0], to: heard.at(-1)!, missed: wrong.map((i) => aimLine(lines, i)) },
    });
  }, [done, missed]);

  const toggle = (i: number) => {
    const next = new Set(missed);
    if (!next.delete(i)) next.add(i);
    setMissed(next);
  };
  const list = (indexes: number[]) => (
    <ol className="sync check-lines">
      {indexes.map((i) => (
        <li key={i}>
          <button aria-pressed={missed.has(i)} onClick={() => toggle(i)}>
            <Words line={lines[i]} />
          </button>
        </li>
      ))}
    </ol>
  );

  if (done) {
    const good = heard.filter((i) => !missed.has(i)).length;
    return (
      <section className="lyrics">
        <h2 role="status">
          {heard.length
            ? `${good} lignes sur ${heard.length}, soit ${Math.round((100 * good) / heard.length)} %`
            : "Aucune ligne chantée"}
        </h2>
        <div className="row">
          <button className="main" onClick={play}>
            Recommencer
          </button>
          <button onClick={onBack}>Changer les réglages</button>
        </div>
        {heard.length > 0 && <p>Touchez les lignes ratées.</p>}
        {list(heard)}
      </section>
    );
  }

  return (
    <section className="lyrics">
      <Karaoke lines={lines} time={time} hiddenFrom={(i) => (hidden.includes(i) ? 0 : undefined)} />
      <div className="row">
        <label className="check">
          <input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
          Tout cacher jusqu'à la fin
        </label>
        <button
          onClick={() => {
            yt.player.current?.pauseVideo();
            setDone(true);
          }}
        >
          Terminer
        </button>
      </div>
      {!secret && heard.length > 0 && (
        <>
          <p>Touchez une ligne si vous l'avez ratée.</p>
          {list(heard.slice(-3).reverse())}
        </>
      )}
    </section>
  );
}
