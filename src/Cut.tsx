import { useEffect, useRef, useState, type ReactNode } from "react";
import { Karaoke, Words } from "./Bars";
import { check, type Gap } from "./game";
import { CloseIcon, HintIcon, LockIcon, OkIcon, PlayIcon, SingIcon } from "./icons";
import type { Song } from "./songs";
import { toWords } from "./text";
import type { useYouTube } from "./youtube";

export type Answer = { marks: boolean[]; won: boolean; hint: boolean };
type Props = {
  song: Song;
  yt: ReturnType<typeof useYouTube>;
  gap: Gap;
  /** Où commencer, en secondes dans les paroles ; la musique s'arrête `lead` secondes avant la coupure. */
  from: number;
  lead: number;
  points: number | string;
  /** Peut demander les initiales. */
  hint: boolean;
  hintLabel?: string;
  /** On peut aussi répondre à voix haute : les autres joueurs jugent. */
  aloud?: boolean;
  tv: boolean;
  onResult: (answer: Answer) => void;
  title: (answer: Answer) => string;
  why?: string;
  /** La musique s'est arrêtée : les mots ont pu être entendus ou vus. */
  onStop?: () => void;
  /** Boutons pour la suite. */
  children: ReactNode;
};

/** Une coupure : la chanson joue, s'arrête, et on donne les mots manquants. */
export function Cut(props: Props) {
  const { song, yt, gap, from, lead, points, hintLabel, aloud, tv, onResult, title, why, children } = props;
  const [phase, setPhase] = useState<"sing" | "guess" | "judge" | "result">("sing");
  const [answer, setAnswer] = useState("");
  const [hint, setHint] = useState(false);
  /** Verdict des autres joueurs, pour une réponse à voix haute. */
  const [verdict, setVerdict] = useState<boolean>();
  // Après un retour en arrière, YouTube renvoie un instant l'ancienne position.
  const armed = useRef(false);
  const bars = useRef<HTMLDivElement>(null);

  const { lines, offset } = song;
  const time = yt.time - offset;
  const cut = gap.t - lead;

  const playFrom = (songTime: number) => {
    yt.player.current?.seekTo(Math.max(0, songTime + offset), true);
    yt.player.current?.playVideo();
  };
  useEffect(() => {
    playFrom(from);
    return () => yt.player.current?.pauseVideo();
  }, []);
  useEffect(() => {
    if (phase === "guess" && yt.playing) yt.player.current?.pauseVideo();
    if (phase !== "sing" || !yt.playing) return;
    if (time < cut) armed.current = true;
    else if (armed.current) {
      yt.player.current?.pauseVideo();
      setPhase("guess");
      props.onStop?.();
    }
  }, [phase, yt.playing, time, cut]);

  // Début, déjà chanté, de la ligne coupée.
  const before = toWords(lines[gap.line].text).slice(0, gap.from).join(" ");
  const typed = toWords(answer);
  const marks = verdict === undefined ? check(gap.words, typed) : gap.words.map(() => verdict);
  const result = { marks, won: marks.every(Boolean), hint };
  const { won } = result;
  const judge = (right: boolean) => {
    setVerdict(right);
    setPhase("result");
    onResult({ marks: gap.words.map(() => right), won: right, hint });
  };

  if (phase !== "sing") {
    const done = phase === "result";
    const listening = done && yt.playing;
    const hidden = lines.slice(gap.line, gap.line + gap.spans);
    const onRecord = hidden.some((l) => l.lrc) && hidden.map((l) => l.lrc ?? l.text).join(" ");
    return (
      <section className="lyrics">
        {done && won && <Confetti />}
        {listening ? (
          <Karaoke lines={lines} time={time} />
        ) : (
          <div className="bars" ref={bars}>
            <p className="bar">
              <span>
                <Words line={lines.slice(0, gap.line).findLast((l) => l.text)} />
              </span>
            </p>
            <label htmlFor="answer" className="bar sung" aria-label={`${gap.words.length} mots à trouver`}>
              {before && <span className="before">{before}</span>}
              {gap.words.map((w, i) => (
                <span key={i} className={`word ${done ? (marks[i] ? "good" : "bad") : ""}`}>
                  {done || phase === "judge" ? w : (typed[i] ?? (hint ? w.match(/[\p{L}\p{N}]/u)![0] : ""))}
                </span>
              ))}
            </label>
          </div>
        )}
        {done ? (
          <>
            <h2 role="status">{title(result)}</h2>
            {why && <p>{why}</p>}
            {onRecord && <p>Sur le disque : {onRecord}</p>}
            {!won && typed.length > 0 && <p>Votre réponse : {answer}</p>}
            <div className="row">
              <button onClick={() => playFrom(gap.t - 4)}>
                <PlayIcon /> Écouter la suite
              </button>
              {children}
            </div>
          </>
        ) : phase === "judge" ? (
          <>
            <h2>Était-ce juste, au mot près ?</h2>
            <div className="row">
              <button className="main" onClick={() => judge(true)}>
                <OkIcon /> Juste
              </button>
              <button className="danger" onClick={() => judge(false)}>
                <CloseIcon /> Faux
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPhase("result");
              onResult(result);
            }}
          >
            <input
              id="answer"
              aria-label="Vos paroles"
              placeholder="À vous…"
              // En plein écran sur un téléphone, le clavier cacherait les paroles : il ne s'ouvre qu'au toucher.
              autoFocus={!tv || matchMedia("(pointer: fine)").matches}
              // Clavier ouvert : garder les bandeaux et la saisie à l'écran.
              onFocus={() => setTimeout(() => bars.current?.scrollIntoView({ behavior: "smooth" }), 300)}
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
              {props.hint && (
                <button type="button" disabled={hint} onClick={() => setHint(true)}>
                  <HintIcon /> {hintLabel ?? "Initiales (points ÷ 2)"}
                </button>
              )}
              {aloud && (
                <button type="button" onClick={() => setPhase("judge")}>
                  <SingIcon /> Répondu à voix haute
                </button>
              )}
              <button className="main">
                <LockIcon /> Je bloque les paroles
              </button>
            </div>
          </form>
        )}
      </section>
    );
  }

  const visible = lines.slice(0, gap.line);
  if (before) {
    // Une différence à cheval sur la coupure dévoilerait la suite.
    const versions = lines[gap.line].versions?.filter((v) => v.from + v.count <= gap.from);
    visible.push({ ...lines[gap.line], text: before, versions });
  }
  return (
    <section className="lyrics">
      <Karaoke lines={visible} time={time} />
      <div className="theme">
        {song.title}
        <b aria-label={typeof points === "number" ? `${points} points` : undefined}>{points}</b>
      </div>
    </section>
  );
}

const Confetti = () => (
  <div className="confetti" aria-hidden>
    {Array.from({ length: 36 }, (_, i) => (
      <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.17) % 1.2}s` }} />
    ))}
  </div>
);
