import { useEffect, useRef, useState } from "react";
import { aimLine } from "./aim";
import { Karaoke, Words } from "./Bars";
import type { Play } from "./history";
import { useRecorder, useReplay, wantsRecord } from "./recorder";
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

  const [record] = useState(wantsRecord);
  const recorder = useRecorder(yt);
  // La voix arrive un peu après la musique, surtout avec des écouteurs sans fil : on déborde sur la suite.
  const spans = new Map<number, [from: number, to: number]>(
    hidden.map((i) => {
      const next = lines.find((l, n) => n > i && isSung(l))?.t ?? Infinity;
      return [i, [lines[i].t + offset - 0.2, Math.min(next, end(i) + 1) + offset + 0.4]];
    }),
  );
  const replay = useReplay(recorder.take, spans);

  const play = async () => {
    if (!yt.ready) return;
    replay.stop();
    setMissed(new Set());
    setDone(false);
    setArmed(false);
    if (record) {
      yt.player.current?.pauseVideo();
      if (!(await recorder.start())) return;
    }
    yt.player.current?.seekTo(0, true);
    yt.player.current?.playVideo();
  };
  useEffect(() => void play(), [yt.ready]);
  useEffect(() => () => yt.player.current?.pauseVideo(), []);
  useEffect(() => {
    if (yt.playing && yt.time - offset < start) setArmed(true);
  }, [yt.playing, yt.time]);
  useEffect(() => {
    if (heard.length === hidden.length) setDone(true);
  }, [heard.length]);
  useEffect(() => {
    if (done) recorder.stop();
  }, [done]);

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
  const listen = (indexes: number[]) => {
    yt.player.current?.pauseVideo();
    if (replay.line !== undefined && (indexes.length > 1 || indexes[0] === replay.line)) replay.stop();
    else replay.play(indexes);
  };
  const list = (indexes: number[]) => (
    <ol className="sync check-lines">
      {indexes.map((i) => (
        <li key={i}>
          <button aria-pressed={missed.has(i)} onClick={() => toggle(i)}>
            <Words line={lines[i]} />
          </button>
          {done && replay.has(i) && (
            <button
              className={replay.line === i ? "main" : ""}
              aria-label={`${replay.line === i ? "Arrêter" : "Réécouter"} : ${lines[i].text}`}
              onClick={() => listen([i])}
            >
              {replay.line === i ? "■" : "▶"}
            </button>
          )}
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
        {recorder.state === "decoding" && <p role="status">Préparation de la réécoute…</p>}
        {recorder.state === "silent" && (
          <p className="error">
            Le micro n'a rien enregistré. Une autre application l'utilise peut-être, ou vos écouteurs n'en ont pas.
          </p>
        )}
        {recorder.take && (
          <button onClick={() => listen(heard)}>
            {replay.line === undefined ? "▶ Tout réécouter" : "■ Arrêter la réécoute"}
          </button>
        )}
        {heard.length > 0 && (
          <p>{recorder.take && "Réécoutez une ligne avec ▶. "}Touchez les paroles des lignes ratées.</p>
        )}
        {list(heard)}
      </section>
    );
  }

  return (
    <section className="lyrics">
      {recorder.state === "asking" && <p role="status">Autorisez le micro pour commencer.</p>}
      {recorder.state === "refused" && (
        <p className="error">Le micro n'est pas accessible : la chanson continue sans enregistrement.</p>
      )}
      <Karaoke lines={lines} time={time} hiddenFrom={(i) => (hidden.includes(i) ? 0 : undefined)} />
      <div className="row">
        <label className="check">
          <input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
          Tout cacher jusqu'à la fin
        </label>
        {recorder.state === "on" && <span className="recording">Enregistrement</span>}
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
