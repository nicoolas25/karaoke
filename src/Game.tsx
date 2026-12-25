import { useEffect, useRef, useState } from "react";
import { Karaoke, Words } from "./Bars";
import { canSingAll, WholeSong } from "./WholeSong";
import { candidates, check, MOMENTS, pickGap, POINTS_PER_WORD, type Gap, type Moment, type Passage } from "./game";
import { Lyrics } from "./Lyrics";
import { toWords, type Line } from "./text";
import { analyse } from "./structure";
import type { Song } from "./songs";
import type { Settings, Step } from "./url";
import { wikiUrl } from "./wiki";
import type { useYouTube } from "./youtube";

type Props = {
  song: Song;
  yt: ReturnType<typeof useYouTube>;
  step?: Step;
  settings: Settings;
  onSettings: (settings: Settings) => void;
  onStep: (step: Step) => void;
  onSave: (song: Song) => void;
  onBack: () => void;
};
type Phase = "choose" | "sing" | "guess" | "result";

/** La pause YouTube n'est pas instantanée : on coupe un peu avant. */
const LEAD = 0.25;
const SHORT_INTRO = 30;

const PASSAGES: Record<Passage, string> = { tous: "Tous", refrain: "Refrain", couplet: "Couplet", piege: "Piège" };

export function Game({ song: saved, yt, step, settings, onSettings, onStep, onSave, onBack }: Props) {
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
  const cut = gap ? gap.t - LEAD : Infinity;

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
    let next = pickGap(lines, size, moment, passage, { asked, played: played.current });
    if (!next) {
      // Tout a été joué : on recommence.
      played.current.clear();
      next = pickGap(lines, size, moment, passage, { asked });
    }
    if (!next) return;
    played.current.add(next.line + next.spans - 1);
    armed.current = false;
    setGap(next);
    setAnswer("");
    setHint(false);
    setPhase("sing");
    playFrom(short ? next.t - SHORT_INTRO : -offset);
  };

  // L'étape vient de l'historique du navigateur : y entrer lance le jeu, en sortir revient aux réglages.
  useEffect(() => {
    if (step === "play" && phase === "choose" && yt.ready) start();
    if (step !== "play" && phase !== "choose") {
      yt.player.current?.pauseVideo();
      setPhase("choose");
    }
  }, [step, yt.ready]);

  if (step === "whole" && canSingAll(lines)) return <WholeSong song={song} yt={yt} onBack={onBack} />;

  if (phase === "choose" || !gap) {
    const fresh = candidates(lines, size, moment, passage, { asked, played: played.current });
    const places = fresh.length ? fresh : candidates(lines, size, moment, passage, { asked });
    const possible = places.length > 0;
    return (
      <section className="choose">
        <div className="theme">
          {size > 1 ? `${size} mots manquants` : "1 mot manquant"}
          <b aria-label={`${size * POINTS_PER_WORD} points`}>{size * POINTS_PER_WORD}</b>
        </div>
        <div className="card">
          <strong>{song.title}</strong>
          <span>{song.artist}</span>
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
              disabled={p !== passage && !pickGap(lines, size, "Au hasard", p)}
              onClick={() => set({ passage: p })}
            >
              {PASSAGES[p]}
            </button>
          ))}
        </fieldset>
        <Structure lines={lines} places={places} moment={moment} />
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
          Démarrer {SHORT_INTRO} s avant la coupure
        </label>
        <button className="main" disabled={!yt.ready || !possible} onClick={() => onStep("play")}>
          Chanter
        </button>
        {!possible && (
          <p className="error">Pas assez de paroles à cet endroit. Choisissez moins de mots ou un autre moment.</p>
        )}
        <button disabled={!yt.ready || !canSingAll(lines)} onClick={() => onStep("whole")}>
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
            {gap.asked && <p>Ce passage a déjà été demandé dans l'émission.</p>}
            {onRecord && <p>Sur le disque : {onRecord}</p>}
            {!won && typed.length > 0 && <p>Votre réponse : {answer}</p>}
            <div className="row">
              <button onClick={() => playFrom(gap.t - 4)}>Écouter la suite</button>
              <button className="main" onClick={start}>
                Rejouer
              </button>
              <button onClick={onBack}>Changer les réglages</button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPhase("result");
              if (won && gain > saved.best) onSave({ ...saved, best: gain });
            }}
          >
            <input
              id="answer"
              aria-label="Vos paroles"
              placeholder="À vous…"
              autoFocus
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

/** La chanson d'un coup d'œil, du début à la fin : un trait par ligne, coloré selon le passage. */
type Places = ReturnType<typeof candidates>;

/** La chanson du début à la fin, une barre par ligne : les hautes peuvent tomber dans la partie manquante. */
const Structure = ({ lines, places, moment }: { lines: Line[]; places: Places; moment: Moment }) => {
  const kinds = analyse(lines);
  const inGap = (i: number) => places.some((p) => p.line <= i && i <= p.last);
  const count = places.length;
  const known = places.filter((p) => p.known);
  const wasAsked = (i: number) => known.some((p) => p.line <= i && i <= p.last);
  const [from, to] = MOMENTS[moment];
  const moved = count > 0 && !places.some(({ line }) => line >= from * lines.length && line <= to * lines.length);
  return (
    <figure>
      <div className="structure" role="img" aria-label="La chanson, du début à la fin">
        {kinds.map(
          (kind, i) =>
            kind && <i key={i} className={`${kind} ${inGap(i) ? "possible" : ""} ${wasAsked(i) ? "asked" : ""}`} />,
        )}
      </div>
      <figcaption>
        <strong>
          {count > 1 && `Partie manquante : ${count} endroits possibles, en barres hautes`}
          {count === 1 && "Partie manquante : un seul endroit possible, en barre haute"}
        </strong>
        {moved && <span>Rien de nouveau à deviner à ce moment-là : la coupure se fera au plus près.</span>}
        <span className="legend">
          <i className="couplet" /> Couplet
          <i className="refrain" /> Refrain
          {kinds.includes("piege") && (
            <>
              <i className="piege" /> Piège : refrain dont les mots changent
            </>
          )}
          {known.length > 0 && (
            <>
              <i className="asked" /> Déjà demandé dans l'émission, une fois sur deux
            </>
          )}
        </span>
      </figcaption>
    </figure>
  );
};

const Confetti = () => (
  <div className="confetti" aria-hidden>
    {Array.from({ length: 36 }, (_, i) => (
      <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.17) % 1.2}s` }} />
    ))}
  </div>
);
