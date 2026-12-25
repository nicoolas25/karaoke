import { useEffect, useState } from "react";
import { Karaoke, Words } from "./Bars";
import { pace, sungLength } from "./rhythm";
import type { Song } from "./songs";
import { toWords, type Line } from "./text";
import type { useYouTube } from "./youtube";

/** Phrases affichées avant de tout cacher. */
const SHOWN = 4;
const isSung = (l: Line) => toWords(l.text).length > 0;
export const canSingAll = (lines: Line[]) => lines.filter(isSung).length > SHOWN;

type Props = { song: Song; yt: ReturnType<typeof useYouTube>; onBack: () => void };

/** Toute la chanson de mémoire : chaque ligne cachée se révèle une fois chantée, on touche celles qu'on a ratées. */
export function WholeSong({ song, yt, onBack }: Props) {
  const { lines, offset } = song;
  const rate = pace(lines);
  const hidden = lines.flatMap((l, i) => (isSung(l) ? [i] : [])).slice(SHOWN);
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
  useEffect(play, []);
  useEffect(() => {
    if (yt.playing && yt.time - offset < start) setArmed(true);
  }, [yt.playing, yt.time]);
  useEffect(() => {
    if (heard.length === hidden.length) setDone(true);
  }, [heard.length]);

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
          <button
            onClick={() => {
              yt.player.current?.pauseVideo();
              onBack();
            }}
          >
            Changer les réglages
          </button>
        </div>
        {heard.length > 0 && <p>Touchez les lignes ratées.</p>}
        {list(heard)}
      </section>
    );
  }

  return (
    <section className="lyrics">
      <Karaoke lines={lines} time={time} isHidden={(i) => hidden.includes(i)} />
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
