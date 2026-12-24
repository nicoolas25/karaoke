import { useEffect, useRef, useState, type CSSProperties } from "react";
import { check, MOMENTS, pickGap, POINTS_PER_WORD, toWords, type Gap, type Moment } from "./game";
import type { Song } from "./songs";
import type { useYouTube } from "./youtube";

type Props = { song: Song; yt: ReturnType<typeof useYouTube>; onScore: (points: number) => void };
type Phase = "choose" | "sing" | "guess" | "result";

/** La pause YouTube n'est pas instantanée : on coupe un peu avant. */
const LEAD = 0.25;
const SHORT_INTRO = 30;

export function Game({ song, yt, onScore }: Props) {
  const [phase, setPhase] = useState<Phase>("choose");
  const [size, setSize] = useState(5);
  const [moment, setMoment] = useState<Moment>("Au hasard");
  const [gap, setGap] = useState<Gap | null>(null);
  const [answer, setAnswer] = useState("");
  const [hint, setHint] = useState(false);
  const [short, setShort] = useState(false);
  // Après un retour en arrière, YouTube renvoie un instant l'ancienne position.
  const armed = useRef(false);

  const { lines, offset } = song;
  const time = yt.time - offset;
  const cut = gap ? lines[gap.line].t - LEAD : Infinity;

  useEffect(() => {
    if (phase === "guess" && yt.playing) yt.player.current?.pauseVideo();
    if (phase !== "sing" || !yt.playing) return;
    if (time < cut) armed.current = true;
    else if (armed.current) {
      yt.player.current?.pauseVideo();
      setPhase("guess");
    }
  }, [phase, yt.playing, time, cut]);

  const playFrom = (songTime: number) => {
    yt.player.current?.seekTo(Math.max(0, songTime + offset), true);
    yt.player.current?.playVideo();
  };

  const start = () => {
    const next = pickGap(lines, size, moment);
    if (!next) return;
    armed.current = false;
    setGap(next);
    setAnswer("");
    setHint(false);
    setPhase("sing");
    playFrom(short ? lines[next.line].t - SHORT_INTRO : -offset);
  };

  if (phase === "choose" || !gap) {
    const possible = pickGap(lines, size, moment) !== null;
    return (
      <section className="choose">
        <h1>{song.title}</h1>
        <p>{song.artist}</p>
        <label className="size">
          <span>
            <strong>{size}</strong> {size > 1 ? "mots manquants" : "mot manquant"}, {size * POINTS_PER_WORD} points
          </span>
          <input type="range" min={1} max={15} value={size} onChange={(e) => setSize(Number(e.target.value))} />
        </label>
        <fieldset className="moments">
          <legend>Où couper la chanson ?</legend>
          {(Object.keys(MOMENTS) as Moment[]).map((m) => (
            <button key={m} aria-pressed={m === moment} onClick={() => setMoment(m)}>
              {m}
            </button>
          ))}
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={short} onChange={(e) => setShort(e.target.checked)} />
          Commencer {SHORT_INTRO} secondes avant la coupure
        </label>
        <button className="main" disabled={!yt.ready || !possible} onClick={start}>
          Chanter
        </button>
        {!possible && <p className="error">Pas assez de paroles à cet endroit. Choisissez moins de mots ou un autre moment.</p>}
      </section>
    );
  }

  const typed = toWords(answer);
  const marks = check(gap.words, typed);
  const won = marks.every(Boolean);
  const points = gap.words.length * POINTS_PER_WORD;
  const gain = hint ? points / 2 : points;

  if (phase === "guess" || phase === "result") {
    const done = phase === "result";
    return (
      <section className="lyrics">
        <p className="line past">{lines.slice(0, gap.line).findLast((l) => l.text)?.text}</p>
        <ol className="boxes" aria-label={`${gap.words.length} mots à trouver`}>
          {gap.words.map((w, i) => (
            <li key={i} className={done ? (marks[i] ? "good" : "bad") : typed[i] ? "filled" : ""}>
              {done ? w : (typed[i] ?? (hint ? `${w.match(/[\p{L}\p{N}]/u)![0].toUpperCase()}…` : ""))}
            </li>
          ))}
        </ol>
        {done ? (
          <>
            <h2 role="status">{won ? `Bravo, ${gain} points !` : "Ce n'étaient pas les bonnes paroles."}</h2>
            {!won && typed.length > 0 && <p>Votre réponse : {answer}</p>}
            {(yt.playing || time > cut + 1) && <Karaoke song={song} time={time} />}
            <div className="row">
              <button onClick={() => playFrom(lines[gap.line].t - 4)}>Écouter la suite</button>
              <button className="main" onClick={start}>
                Rejouer
              </button>
              <button
                onClick={() => {
                  yt.player.current?.pauseVideo();
                  setPhase("choose");
                }}
              >
                Changer les réglages
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPhase("result");
              if (won && gain > song.best) onScore(gain);
            }}
          >
            <input
              aria-label="Vos paroles"
              placeholder="À vous…"
              autoFocus
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
            <p className={typed.length > gap.words.length ? "error" : ""}>
              {typed.length} mots sur {gap.words.length}
            </p>
            <div className="row">
              <button type="button" disabled={hint} onClick={() => setHint(true)}>
                Initiales (points ÷ 2)
              </button>
              <button className="main">Je bloque les paroles</button>
            </div>
          </form>
        )}
      </section>
    );
  }

  return (
    <section className="lyrics">
      <Karaoke song={song} time={time} hideFrom={gap.line} />
      <p>
        {points} points, {gap.words.length} mots à trouver
      </p>
    </section>
  );
}

/** Ligne en cours qui se remplit, et ligne suivante. Rien n'est montré à partir de `hideFrom`. */
function Karaoke({ song, time, hideFrom = Infinity }: { song: Song; time: number; hideFrom?: number }) {
  const { lines } = song;
  const i = Math.min(lines.findLastIndex((l) => l.t <= time), hideFrom - 1);
  const line = lines[i];
  const next = i + 1 < hideFrom ? lines[i + 1] : undefined;
  const length = line ? Math.min((lines[i + 1]?.t ?? Infinity) - line.t, 1 + toWords(line.text).length * 0.6) : 1;
  const progress = line ? Math.min(1, (time - line.t) / length) : 0;
  return (
    <div className="karaoke">
      <p className="line now" style={{ "--p": `${progress * 100}%` } as CSSProperties}>
        <span>{line?.text || "♪"}</span>
      </p>
      <p className="line next">{next?.text || "\u00a0"}</p>
    </div>
  );
}
