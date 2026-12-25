import { useEffect, useRef, useState } from "react";
import { aimAt } from "./aim";
import { Karaoke, Words } from "./Bars";
import { canSingAll, WholeSong } from "./WholeSong";
import {
  candidates,
  check,
  MOMENTS,
  pickGap,
  POINTS_PER_WORD,
  reviewGap,
  type Gap,
  type Moment,
  type Passage,
} from "./game";
import type { Aim, Play } from "./history";
import { Lyrics } from "./Lyrics";
import { describe, measure } from "./difficulty";
import { toWords, type Line } from "./text";
import { RULES, type Rules } from "./rules";
import { Structure } from "./Structure";
import type { Song } from "./songs";
import { analyse } from "./structure";
import type { Settings, Step } from "./url";
import { wikiUrl } from "./wiki";
import type { useYouTube } from "./youtube";

type Props = {
  song: Song;
  yt: ReturnType<typeof useYouTube>;
  step?: Step;
  settings: Settings;
  rules: Rules;
  onRules: () => void;
  onSettings: (settings: Settings) => void;
  onStep: (step: Step) => void;
  onSave: (song: Song) => void;
  onPlay: (play: Omit<Play, "song" | "video">) => void;
  /** Passage imposé par la révision, et de quoi passer au suivant. */
  aim?: Aim;
  tv: boolean;
  onNext?: () => void;
  onBack: () => void;
};
type Phase = "choose" | "sing" | "guess" | "result";

const PASSAGES: Record<Passage, string> = { tous: "Tous", refrain: "Refrain", couplet: "Couplet", piege: "Piège" };

export function Game({
  song: saved,
  yt,
  step,
  settings,
  rules,
  onRules,
  onSettings,
  onStep,
  onSave,
  onPlay,
  aim,
  tv,
  onNext,
  onBack,
}: Props) {
  // Au choix : le texte de l'émission ou celui des paroles synchronisées.
  const song: Song = saved.plain
    ? { ...saved, lines: saved.lines.map(({ t, text, lrc }) => ({ t, text: lrc ?? text })) }
    : saved;
  const [phase, setPhase] = useState<Phase>("choose");
  const { size, moment, passage, short } = settings;
  const set = (change: Partial<Settings>) => onSettings({ ...settings, ...change });
  const [gap, setGap] = useState<Gap | null>(null);
  const [answer, setAnswer] = useState("");
  const [hint, setHint] = useState(false);
  // Après un retour en arrière, YouTube renvoie un instant l'ancienne position.
  const armed = useRef(false);
  const bars = useRef<HTMLDivElement>(null);
  const played = useRef(new Set<number>());

  const { lines, offset, asked } = song;
  const time = yt.time - offset;
  const cut = gap ? gap.t - rules.lead : Infinity;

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
    let next = aim && reviewGap(lines, aim);
    next ??= pickGap(lines, size, moment, passage, { asked, rules, played: played.current });
    if (!next) {
      // Tout a été joué : on recommence.
      played.current.clear();
      next = pickGap(lines, size, moment, passage, { asked, rules });
    }
    if (!next) return;
    played.current.add(next.line + next.spans - 1);
    armed.current = false;
    setGap(next);
    setAnswer("");
    setHint(false);
    setPhase("sing");
    playFrom(short ? next.t - rules.intro : -offset);
  };

  // L'étape vient de l'historique du navigateur : y entrer lance le jeu, en sortir revient aux réglages.
  useEffect(() => {
    if (step === "play" && phase === "choose" && yt.ready) start();
    if (step !== "play" && phase !== "choose") {
      yt.player.current?.pauseVideo();
      setPhase("choose");
    }
  }, [step, yt.ready]);

  if (step === "whole" && canSingAll(lines, rules.shown))
    return <WholeSong song={song} shown={rules.shown} yt={yt} onPlay={onPlay} onBack={onBack} />;

  if (phase === "choose" || !gap) {
    const fresh = candidates(lines, size, moment, passage, { asked, rules, played: played.current });
    const places = fresh.length ? fresh : candidates(lines, size, moment, passage, { asked, rules });
    const possible = places.length > 0;
    const stats = measure(lines);
    return (
      <section className="choose">
        <div className="theme">
          {size > 1 ? `${size} mots manquants` : "1 mot manquant"}
          <b aria-label={`${size * POINTS_PER_WORD} points`}>{size * POINTS_PER_WORD}</b>
        </div>
        <div className="card">
          <strong>{song.title}</strong>
          <span>{song.artist}</span>
          {stats && <small>{describe(stats)}</small>}
        </div>
        <label className="size">
          Combien de mots à trouver ?
          <input type="range" min={1} max={15} value={size} onChange={(e) => set({ size: Number(e.target.value) })} />
        </label>
        <fieldset className="moments">
          <legend>À quel moment ?</legend>
          {(Object.keys(MOMENTS) as Moment[]).map((m) => (
            <button key={m} aria-pressed={m === moment} onClick={() => set({ moment: m })}>
              {m}
            </button>
          ))}
        </fieldset>
        <fieldset className="moments">
          <legend>Dans quel passage ?</legend>
          {(Object.keys(PASSAGES) as Passage[]).map((p) => (
            <button
              key={p}
              aria-pressed={p === passage}
              disabled={p !== passage && !candidates(lines, size, "Au hasard", p, { asked, rules }).length}
              onClick={() => set({ passage: p })}
            >
              {PASSAGES[p]}
            </button>
          ))}
        </fieldset>
        <Structure lines={lines} places={places} moment={moment} />
        <button onClick={onRules}>Comment est-ce choisi ?</button>
        {saved.wiki && (
          <fieldset className="tabs">
            <legend>Quelles paroles ?</legend>
            <button aria-pressed={!saved.plain} onClick={() => onSave({ ...saved, plain: false })}>
              Celles de l'émission
            </button>
            <button aria-pressed={!!saved.plain} onClick={() => onSave({ ...saved, plain: true })}>
              Celles du disque
            </button>
          </fieldset>
        )}
        {saved.wiki && !saved.plain && (
          <small>
            Texte du <a href={wikiUrl(saved.wiki)}>wiki de l'émission</a>. Les mots <mark>soulignés</mark> diffèrent du
            disque, dont la version s'affiche au-dessus.
          </small>
        )}
        <label className="check">
          <input type="checkbox" checked={short} onChange={(e) => set({ short: e.target.checked })} />
          Démarrer {rules.intro} s avant la coupure
        </label>
        <button className="main" disabled={!yt.ready || !possible} onClick={() => onStep("play")}>
          Chanter
        </button>
        {!possible && (
          <p className="error">
            {candidates(lines, size, moment, passage, { asked, rules: RULES }).length
              ? "Vos règles de coupure ne laissent aucun endroit possible. Assouplissez-les, ou remettez-les à zéro."
              : "Pas assez de paroles à cet endroit. Choisissez moins de mots ou un autre moment."}
          </p>
        )}
        <button disabled={!yt.ready || !canSingAll(lines, rules.shown)} onClick={() => onStep("whole")}>
          Chanson entière de mémoire
        </button>
        <Lyrics song={saved} />
      </section>
    );
  }

  // Début, déjà chanté, de la ligne coupée.
  const before = toWords(lines[gap.line].text).slice(0, gap.from).join(" ");
  const typed = toWords(answer);
  const marks = check(gap.words, typed);
  const won = marks.every(Boolean);
  const points = gap.words.length * POINTS_PER_WORD;
  const gain = hint ? points / 2 : points;

  if (phase === "guess" || phase === "result") {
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
                  {done ? w : (typed[i] ?? (hint ? w.match(/[\p{L}\p{N}]/u)![0] : ""))}
                </span>
              ))}
            </label>
          </div>
        )}
        {done ? (
          <>
            <h2 role="status">{won ? `Bravo, ${gain} points !` : "Ce n'étaient pas les bonnes paroles."}</h2>
            <p>Pourquoi ici ? {gap.why[0].toUpperCase() + gap.why.slice(1)}</p>
            {onRecord && <p>Sur le disque : {onRecord}</p>}
            {!won && typed.length > 0 && <p>Votre réponse : {answer}</p>}
            <div className="row">
              <button onClick={() => playFrom(gap.t - 4)}>Écouter la suite</button>
              <button className={onNext ? "" : "main"} onClick={start}>
                Rejouer
              </button>
              <button onClick={onBack}>{aim ? "Retour à la révision" : "Changer les réglages"}</button>
              {onNext && (
                <button className="main" onClick={onNext}>
                  Passage suivant
                </button>
              )}
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPhase("result");
              onPlay({
                date: Date.now(),
                right: marks.filter(Boolean).length,
                total: marks.length,
                hint: hint || undefined,
                aim: aimAt(gap.line, gap.from, gap.words),
                kind: analyse(lines)[gap.line] ?? undefined,
                moment: moment === "Au hasard" ? undefined : moment,
                passage: passage === "tous" ? undefined : passage,
              });
              if (won && gain > saved.best) onSave({ ...saved, best: gain });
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
        <b aria-label={`${points} points`}>{points}</b>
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
