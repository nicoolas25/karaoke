import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Karaoke, Words } from "./Bars";
import { spell, spoken, sungAfter } from "./fill";
import { check, initial, isInitial, readAnswer, startOf, withInitials, type Gap } from "./game";
import { CloseIcon, HintIcon, LockIcon, NextIcon, OkIcon, PlayIcon, SingIcon } from "./icons";
import type { Ear } from "./listen";
import { free, openMic } from "./recorder";
import { pace, syllables } from "./rhythm";
import type { Song } from "./songs";
import { joinWords, toWords } from "./text";
import { stopBefore, verdictAt } from "./verdict";
import { useStopAt, type useYouTube } from "./youtube";

export type Answer = { marks: boolean[]; won: boolean; hint: boolean };
type Props = {
  song: Song;
  yt: ReturnType<typeof useYouTube>;
  gap: Gap;
  /** Trou suivant de la même chanson : elle s'arrête avant, pour ne pas le dévoiler. */
  next?: Gap;
  /** Où commencer, en secondes dans les paroles ; la musique s'arrête `lead` secondes avant la coupure. */
  from: number;
  lead: number;
  points: number | string;
  /** Peut demander les initiales. */
  hint: boolean;
  hintLabel?: string;
  /** Joueur du match qui chante : il peut aussi répondre à voix haute, et les autres jugent. */
  singer?: string;
  tv: boolean;
  /** Pré-remplit la réponse avec ce qui est chanté. */
  ear?: Ear;
  onResult: (answer: Answer) => void;
  title: (answer: Answer) => string;
  why?: string;
  /** La musique s'est arrêtée : les mots ont pu être entendus ou vus. */
  onStop?: () => void;
  /** Boutons pour la suite. */
  children: ReactNode;
};

/** L'écoute commence un peu avant la coupure : les paroles connues servent de repère. */
const WARMUP = 8;
/** Réponse bloquée, la chanson reprend un peu avant la coupure. */
const REWIND = 4;
/** Secondes réécoutées avant la coupure, pendant qu'on cherche. */
const REPLAY = 10;

/**
 * Une coupure : la chanson joue, s'arrête, et on donne les mots manquants. Une fois la réponse bloquée,
 * la chanson reprend, juste ou faux : c'est le chanteur qui donne la réponse, puis vient le verdict.
 */
export function Cut(props: Props) {
  const { song, yt, gap, next, from, lead, points, hintLabel, singer, tv, ear, onResult, title, why, children } = props;
  const [phase, setPhase] = useState<"sing" | "guess" | "judge" | "reveal" | "result">("sing");
  const [answer, setAnswer] = useState("");
  const [hint, setHint] = useState(false);
  /** Mots écartés par les initiales, montrés au-dessus de leur case. */
  const [out, setOut] = useState<Record<number, string>>({});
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
  const mic = useRef<MediaStream | null>(null);
  /** Instant de l'arrêt de la musique dans le son écouté ; rien tant qu'on n'écoute pas la réponse. */
  const [stopAt, setStopAt] = useState<number | null>(null);
  const [hearing, setHearing] = useState(false);
  /** La réponse suit encore ce qui est entendu : personne ne l'a corrigée. */
  const [auto, setAuto] = useState(false);
  const alive = useRef(true);
  /** Ouvre le micro ; sans lui, on répond au clavier. */
  const open = async () => {
    const stream = await openMic().catch(() => null);
    if (stream && !alive.current) free(stream);
    else mic.current = stream;
    return alive.current;
  };
  const closeMic = () => {
    if (mic.current) free(mic.current);
    mic.current = null;
  };
  useEffect(() => {
    alive.current = true;
    if (ear) void open().then((here) => here && playFrom(from));
    else playFrom(from);
    return () => {
      alive.current = false;
      yt.player.current?.pauseVideo();
      ear?.close();
      closeMic();
    };
  }, []);

  const warm = useRef(false);
  const listenFrom = (stop: number) => {
    setStopAt(stop);
    setAuto(true);
    setHearing(true);
  };
  const stopHearing = () => {
    if (!hearing) return;
    ear?.stop();
    closeMic();
    setHearing(false);
  };
  const singAgain = async () => {
    yt.player.current?.pauseVideo();
    if (!(await open()) || !mic.current || !ear) return;
    setAnswer("");
    setOut({});
    void ear.start(mic.current);
    listenFrom(0);
  };
  useEffect(() => {
    if (phase !== "sing" || !yt.playing) return;
    if (time < cut) {
      armed.current = true;
      if (time > cut - WARMUP && !warm.current && mic.current && ear?.state === "ready") {
        warm.current = true;
        void ear.start(mic.current);
      }
    } else if (armed.current) {
      yt.player.current?.pauseVideo();
      if (warm.current && ear) listenFrom(ear.seconds.current);
      else closeMic();
      setPhase("guess");
      props.onStop?.();
    }
  }, [phase, yt.playing, time, cut]);

  const answered = verdictAt(lines, gap);
  const stop = next ? stopBefore(lines, gap, next, lead) : Infinity;
  useEffect(() => {
    if (phase === "reveal" && time >= Math.min(answered, stop)) setPhase("result");
  }, [phase, time]);

  // Début, déjà chanté, de la ligne coupée.
  const before = startOf(lines[gap.line].text, gap.from);
  // Seul le nombre de mots attendu compte ici, et leur orthographe quand ils se prononcent pareil.
  const sung = useMemo(() => {
    if (stopAt === null || !ear) return [];
    const known = [...lines.slice(Math.max(0, gap.line - 3), gap.line).map((l) => l.text), before].flatMap(toWords);
    return spell(sungAfter(known, spoken(ear.pieces), stopAt), gap.words);
  }, [ear?.pieces, stopAt]);
  useEffect(() => {
    if (auto && hint) correct(sung);
    else if (auto) setAnswer(joinWords(sung));
  }, [sung, auto]);
  const full = sung.length === gap.words.length;
  useEffect(() => {
    if (!hearing) return;
    // Tous les mots y sont : le dernier a encore le temps de se finir. Sinon, on attend un peu plus que la durée chantée.
    const wait = full ? 1.5 : syllables(joinWords(gap.words)) * pace(lines) * 1.5 + 5;
    const timer = setTimeout(stopHearing, wait * 1000);
    return () => clearTimeout(timer);
  }, [hearing, full]);
  const reading = stopAt !== null && !hearing && !ear?.over;
  const input = useRef<HTMLInputElement>(null);
  const keyboard = !tv || matchMedia("(pointer: fine)").matches;
  /** Toucher un mot le sélectionne dans la réponse, pour le corriger. */
  const select = (e: MouseEvent, i: number) => {
    const word = typed[i];
    if (!word || !input.current) return;
    e.preventDefault();
    input.current.focus();
    input.current.setSelectionRange(word.at, word.end);
  };

  const typed = readAnswer(answer, gap.words);
  const texts = typed.map((w) => w.text);
  const written = texts.filter((w) => !isInitial(w)).length;
  /** Les initiales prennent la place des mots qui ne vont pas. */
  function correct(words: string[]) {
    const { kept, out } = withInitials(words, gap.words);
    setAnswer(joinWords(kept));
    setOut(out);
  }
  // Prêt à écrire à la place de la première initiale.
  useEffect(() => {
    if (!hint || auto || !keyboard) return;
    const hole = typed.find((w) => isInitial(w.text));
    input.current?.focus();
    input.current?.setSelectionRange(hole?.at ?? answer.length, hole?.end ?? answer.length);
  }, [hint]);
  const write = (text: string) => {
    const next = readAnswer(text, gap.words);
    // Un nouveau mot dans la case : celui qui en avait été écarté n'a plus d'intérêt.
    const replaced = (i: number) => next[i] && !isInitial(next[i].text) && next[i].text !== texts[i];
    setOut(Object.fromEntries(Object.entries(out).filter(([i]) => !replaced(Number(i)))));
    setAnswer(text);
  };
  const marks = verdict === undefined ? check(gap.words, texts) : gap.words.map(() => verdict);
  const result = { marks, won: marks.every(Boolean), hint };
  const { won } = result;
  // Perdu : plus rien à cacher. Avant le verdict, rien ne doit le laisser deviner.
  const secret = next && (phase === "reveal" || (phase === "result" && won)) ? next : undefined;
  // Tant qu'on cherche, la chanson ne dépasse jamais la coupure : relancée depuis le lecteur, elle rejoue ce qui précède.
  const searching = phase === "sing" || phase === "guess";
  const limit = searching ? cut : secret ? stop : null;
  const seeking = useStopAt(yt, limit === null ? null : limit + offset, () => replay());
  const replay = () => {
    stopHearing();
    seeking();
    playFrom(searching ? cut - REPLAY : gap.t - REWIND);
  };
  const judge = (right: boolean) => {
    setVerdict(right);
    setPhase("result");
    onResult({ marks: gap.words.map(() => right), won: right, hint });
  };

  if (phase !== "sing") {
    const done = phase === "result";
    const locked = phase === "reveal";
    const listening = (done || locked) && yt.playing;
    const hiddenFrom = (i: number) =>
      done || i < gap.line || i >= gap.line + gap.spans ? undefined : i === gap.line ? gap.from : 0;
    const hidden = lines.slice(gap.line, gap.line + gap.spans);
    const onRecord = hidden.some((l) => l.lrc) && hidden.map((l) => l.lrc ?? l.text).join(" ");
    return (
      <section className="lyrics">
        {done && won && <Confetti />}
        {listening && (
          <Karaoke lines={secret ? lines.slice(0, secret.line) : lines} time={time} hiddenFrom={hiddenFrom} />
        )}
        <div className="bars" ref={bars}>
          {!listening && (
            <p className="bar">
              <span>
                <Words line={lines.slice(0, gap.line).findLast((l) => l.text)} />
              </span>
            </p>
          )}
          <label htmlFor="answer" className="bar sung" aria-label={`${gap.words.length} mots à trouver`}>
            {before && <span className="before">{before}</span>}
            {gap.words.map((w, i) => (
              <span key={i} className="slot">
                {phase === "guess" && out[i] && (
                  <button
                    type="button"
                    className="out"
                    aria-label={`Effacer « ${out[i]} »`}
                    onClick={() => setOut(({ [i]: _, ...rest }) => rest)}
                  >
                    {out[i]} <CloseIcon />
                  </button>
                )}
                <span onClick={(e) => select(e, i)} className={`word ${done ? (marks[i] ? "good" : "bad") : ""}`}>
                  {done || phase === "judge"
                    ? w
                    : texts[i] && !isInitial(texts[i])
                      ? texts[i]
                      : hint && <b className="initial">{initial(w)}</b>}
                </span>
              </span>
            ))}
          </label>
        </div>
        {locked ? (
          <>
            <h2 role="status">Réponse bloquée. Écoutez…</h2>
            <div className="row">
              <button onClick={() => setPhase("result")}>
                <NextIcon /> Voir le verdict
              </button>
            </div>
          </>
        ) : done ? (
          <>
            <h2 role="status">{title(result)}</h2>
            {why && <p>{why}</p>}
            {onRecord && <p>Sur le disque : {onRecord}</p>}
            {!won && written > 0 && <p>Votre réponse : {answer}</p>}
            <div className="row">
              <button onClick={replay}>
                <PlayIcon /> Réécouter le passage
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
              stopHearing();
              setAuto(false);
              setPhase("reveal");
              playFrom(gap.t - REWIND);
              onResult(result);
            }}
          >
            <input
              ref={input}
              id="answer"
              aria-label="Vos paroles"
              placeholder={hearing ? "Chantez, je vous écoute…" : "À vous…"}
              // En plein écran sur un téléphone, le clavier cacherait les paroles : il ne s'ouvre qu'au toucher.
              autoFocus={!hearing && keyboard}
              // Clavier ouvert : garder les bandeaux et la saisie à l'écran.
              onFocus={() => setTimeout(() => bars.current?.scrollIntoView({ behavior: "smooth" }), 300)}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={answer}
              onChange={(e) => {
                stopHearing();
                setAuto(false);
                write(e.target.value);
              }}
            />
            <p className={typed.length > gap.words.length ? "error" : ""}>
              {written} mots sur {gap.words.length}
            </p>
            {hearing && (
              <p className="recording">{singer ? `J'écoute ${singer}. Silence, les autres !` : "Je vous écoute"}</p>
            )}
            {ear && stopAt === null && <p role="status">Le micro n'a pas pu écouter. Écrivez les paroles.</p>}
            {reading && <p role="status">J'écris vos derniers mots…</p>}
            {ear?.over && auto && (
              <p role="status">
                {answer
                  ? "Voilà ce que j'ai entendu. Touchez un mot pour le corriger."
                  : "Je n'ai rien entendu. Écrivez les paroles."}
              </p>
            )}
            <div className="row">
              <button type="button" onClick={replay}>
                <PlayIcon /> Réécouter {REPLAY} s
              </button>
              {props.hint && (
                <button
                  type="button"
                  disabled={hint}
                  onClick={() => {
                    setHint(true);
                    correct(texts);
                  }}
                >
                  <HintIcon /> {hintLabel ?? "Initiales (points ÷ 2)"}
                </button>
              )}
              {hearing && (
                <button type="button" onClick={stopHearing}>
                  <OkIcon /> J'ai fini de chanter
                </button>
              )}
              {stopAt !== null && !hearing && !reading && ear?.state === "ready" && (
                <button type="button" onClick={singAgain}>
                  <SingIcon /> Rechanter
                </button>
              )}
              {singer && (
                <button
                  type="button"
                  onClick={() => {
                    stopHearing();
                    setAuto(false);
                    setPhase("judge");
                  }}
                >
                  <SingIcon /> Répondu à voix haute
                </button>
              )}
              <button
                className="main"
                // En match, une réponse à moitié entendue coûterait les points.
                disabled={!!singer && auto && (hearing || reading)}
              >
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
    const versions = lines[gap.line].versions?.filter((v) => v.from + v.count <= before.split(/\s+/).length);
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
