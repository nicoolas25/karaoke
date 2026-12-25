import { useEffect, useRef, useState } from "react";
import { OkIcon, PlayIcon, RetryIcon } from "./icons";
import { INTRO, sungLines } from "./match";
import { Offset } from "./Offset";
import type { Song } from "./songs";
import type { useYouTube } from "./youtube";

type Props = {
  song: Song;
  yt: ReturnType<typeof useYouTube>;
  onOffset: (offset: number) => void;
  /** `heard` : dernier instant écouté de la vidéo. */
  onDone: (heard: number) => void;
};

/** Calage avant un tour de match : seulement les premières lignes, pour ne rien dévoiler de la suite. */
export function MatchSync({ song, yt, onOffset, onDone }: Props) {
  const { lines, offset } = song;
  const sung = sungLines(lines);
  const shown = sung.slice(0, INTRO).map((i) => lines[i]);
  const end = (lines[sung[INTRO]]?.t ?? Infinity) - 0.3;
  /** Où la vidéo se met en pause. */
  const [limit, setLimit] = useState(end + offset);
  const heard = useRef(0);
  const time = yt.time - offset;
  const now = shown.findLastIndex((l) => l.t <= time);

  const listen = (from: number) => {
    yt.player.current?.seekTo(Math.max(0, from), true);
    yt.player.current?.playVideo();
  };
  // Une longue introduction est sautée.
  const restart = () => {
    setLimit(end + offset);
    listen(shown[0].t + offset - 5);
  };
  useEffect(() => {
    restart();
    return () => yt.player.current?.pauseVideo();
  }, []);
  useEffect(() => {
    if (!yt.playing) return;
    if (yt.time < limit) heard.current = Math.max(heard.current, yt.time);
    // Après un retour en arrière, YouTube renvoie un instant l'ancienne position : on ne s'arrête qu'une fois lancé.
    else if (heard.current > 0) yt.player.current?.pauseVideo();
  }, [yt.time, yt.playing, limit]);

  return (
    <section className="setup sync-step">
      <h2>Calez les paroles</h2>
      <p>
        Touchez une ligne au moment où elle commence à être chantée. La suite reste cachée, et la coupure ne tombera pas
        dans ce que vous entendez ici.
      </p>
      <ol className="sync">
        {shown.map((l, i) => (
          <li key={i}>
            <button
              className={i === now ? "now" : ""}
              disabled={!yt.playing}
              onClick={() => {
                const next = yt.player.current!.getCurrentTime() - l.t;
                onOffset(next);
                setLimit(end + next);
              }}
            >
              {l.text}
            </button>
          </li>
        ))}
      </ol>
      <Offset offset={offset} onOffset={onOffset} />
      <div className="row">
        <button onClick={restart}>
          <RetryIcon /> Réécouter
        </button>
        {!yt.playing && (
          <button
            onClick={() => {
              setLimit(yt.time + 15);
              yt.player.current?.playVideo();
            }}
          >
            <PlayIcon /> Écouter plus loin
          </button>
        )}
        <button className="main" onClick={() => onDone(heard.current)}>
          <OkIcon /> C'est calé
        </button>
      </div>
    </section>
  );
}
