import { useEffect, useRef, useState } from "react";
import { aimAt } from "./aim";
import { Cut } from "./Cut";
import { canSingAll, WholeSong } from "./WholeSong";
import { candidates, check, MOMENTS, pickGap, reviewGap, type Gap, type Moment, type Passage } from "./game";
import type { Aim, Play } from "./history";
import { Lyrics } from "./Lyrics";
import { brief, describe, measure } from "./difficulty";
import { BackIcon, DownloadIcon, MemoryIcon, NextIcon, OkIcon, RetryIcon, SettingsIcon, SingIcon, SyncIcon } from "./icons";
import { canListen, saveWantsListen, useListen, wantsListen, type Ear } from "./listen";
import { RULES, type Rules } from "./rules";
import { Synced } from "./Synced";
import { Structure } from "./Structure";
import { pointsFor } from "./points";
import type { Song, Sync } from "./songs";
import { analyse } from "./structure";
import type { Settings, Step } from "./url";
import type { useYouTube } from "./youtube";

type Props = {
  song: Song;
  sync?: Sync;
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
const PASSAGES: Record<Passage, string> = { tous: "Tous", refrain: "Refrain", couplet: "Couplet", piege: "Piège" };
const PASSAGE_TEXTS: Record<Passage, string> = {
  tous: "tous les passages",
  refrain: "refrain",
  couplet: "couplet",
  piege: "piège",
};

export function Game({
  song,
  sync,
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
  const { size, moment, short } = settings;
  const set = (change: Partial<Settings>) => onSettings({ ...settings, ...change });
  const ear = useListen();
  /** Pré-remplir la réponse avec ce qui est chanté. */
  const [fill, setFill] = useState(() => wantsListen("remplir"));
  // Déjà sur l'appareil : se prépare tout seul. Sinon, le téléchargement se demande.
  useEffect(() => {
    if (fill && ear.kept) ear.load();
  }, [fill, ear.kept]);
  const [options, setOptions] = useState(false);
  const [gap, setGap] = useState<Gap | null>(null);
  // Chaque tirage relance la chanson, même sur le même passage.
  const [round, setRound] = useState(0);
  const played = useRef(new Set<number>());

  const { lines, offset, asked } = song;
  // Un passage gardé de la chanson précédente peut manquer dans celle-ci.
  const inPassage = (p: Passage) => candidates(lines, size, "Au hasard", p, { asked, rules }).length > 0;
  const passage = settings.passage !== "tous" && !inPassage(settings.passage) ? "tous" : settings.passage;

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
    setGap(next);
    setRound(round + 1);
  };

  // L'étape vient de l'historique du navigateur : y entrer lance le jeu, en sortir revient aux réglages.
  useEffect(() => {
    if (step === "play" && !gap && yt.ready) start();
    if (step !== "play") setGap(null);
  }, [step, yt.ready]);

  if (step === "whole" && canSingAll(lines, rules.shown))
    return <WholeSong song={song} shown={rules.shown} yt={yt} ear={ear} onPlay={onPlay} onBack={onBack} />;

  if (step !== "play" || !gap) {
    const fresh = candidates(lines, size, moment, passage, { asked, rules, played: played.current });
    const places = fresh.length ? fresh : candidates(lines, size, moment, passage, { asked, rules });
    const possible = places.length > 0;
    const stats = measure(lines);
    return (
      <section className="choose">
        <div className="card">
          <strong>{song.title}</strong>
          <span>{song.artist}</span>
          <Synced sync={sync} />
          {stats && <small>{brief(stats)}</small>}
        </div>
        {sync !== "sûr" && (
          <div className="tabs">
            <button onClick={() => onSave({ ...song, saved: Date.now() })}>
              <OkIcon /> Le calage est bon
            </button>
            <button onClick={() => onStep("edit")}>
              <SyncIcon /> Caler
            </button>
          </div>
        )}
        <label className="size">
          <span className="theme">
            {size > 1 ? `${size} mots manquants` : "1 mot manquant"}
            <b aria-label={`${pointsFor(size)} points`}>{pointsFor(size)}</b>
          </span>
          <input type="range" min={1} max={15} value={size} onChange={(e) => set({ size: Number(e.target.value) })} />
          {size > 9 && <small>50 points au maximum, comme dans l'émission : un thème n'y dépasse pas 9 mots.</small>}
        </label>
        <button className="main sing" disabled={!yt.ready || !possible} onClick={() => onStep("play")}>
          <SingIcon /> Chanter
        </button>
        {!possible && (
          <p className="error">
            {candidates(lines, size, moment, passage, { asked, rules: RULES }).length
              ? "Vos règles de choix des passages ne laissent aucun endroit possible. Assouplissez-les, ou remettez-les à zéro."
              : "Pas assez de paroles à cet endroit. Choisissez moins de mots ou un autre moment."}
          </p>
        )}
        <button disabled={!yt.ready || !canSingAll(lines, rules.shown)} onClick={() => onStep("whole")}>
          <MemoryIcon /> Chanson entière de mémoire
        </button>
        <details className="options" open={options} onToggle={(e) => setOptions(e.currentTarget.open)}>
          <summary>
            Options : {moment.toLowerCase()}, {PASSAGE_TEXTS[passage]},{" "}
            {short ? `${rules.intro} s avant la coupure` : "depuis le début"}
            {fill && ", avec ma voix"}
          </summary>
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
                disabled={p !== passage && !inPassage(p)}
                onClick={() => set({ passage: p })}
              >
                {PASSAGES[p]}
              </button>
            ))}
          </fieldset>
          {stats && <p>{describe(stats)}</p>}
          <Structure lines={lines} places={places} moment={moment} />
          <label className="check">
            <input type="checkbox" checked={short} onChange={(e) => set({ short: e.target.checked })} />
            Démarrer {rules.intro} s avant la coupure
          </label>
          {canListen() && (
            <label className="check">
              <input
                type="checkbox"
                checked={fill}
                onChange={(e) => {
                  setFill(e.target.checked);
                  saveWantsListen("remplir", e.target.checked);
                }}
              />
              Remplir les mots avec ma voix
            </label>
          )}
          {fill && <EarState ear={ear} />}
          <button onClick={onRules}>
            <SettingsIcon /> Régler le choix des passages
          </button>
        </details>
        <Lyrics song={song} />
      </section>
    );
  }

  const points = pointsFor(gap.words.length);
  return (
    <Cut
      key={round}
      song={song}
      yt={yt}
      gap={gap}
      from={short ? gap.t - rules.intro : -offset}
      lead={rules.lead}
      points={points}
      hint
      tv={tv}
      ear={fill && (ear.state === "ready" || ear.state === "loading") ? ear : undefined}
      onResult={({ marks, hint }) => {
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
      }}
      title={({ won, hint }) =>
        won ? `Bravo, ${hint ? points / 2 : points} points !` : "Ce n'étaient pas les bonnes paroles."
      }
      why={`Pourquoi ici ? ${gap.why[0].toUpperCase() + gap.why.slice(1)}`}
    >
      <button className={onNext ? "" : "main"} onClick={start}>
        <RetryIcon /> Rejouer
      </button>
      <button onClick={onBack}>
        {aim ? <BackIcon /> : <SettingsIcon />} {aim ? "Retour à la révision" : "Changer les réglages"}
      </button>
      {onNext && (
        <button className="main" onClick={onNext}>
          <NextIcon /> Passage suivant
        </button>
      )}
    </Cut>
  );
}

/** Où en est la reconnaissance vocale, et de quoi la télécharger. */
function EarState({ ear }: { ear: Ear }) {
  if (ear.state === "off" && !ear.kept)
    return (
      <button onClick={ear.load}>
        <DownloadIcon /> Télécharger l'écoute (86 Mo, une fois)
      </button>
    );
  if (ear.state === "failed") return <p className="error">L'écoute n'a pas pu démarrer.</p>;
  if (ear.state === "ready")
    return (
      <p>
        Le site écoute autour de la coupure et écrit ce que vous chantez. Vous corrigez avant de valider. Votre voix
        reste sur cet appareil. Reconnaissance vocale : <a href="https://huggingface.co/Banafo/Kroko-ASR">Kroko ASR</a>{" "}
        (CC BY-SA).
      </p>
    );
  const busy = ear.progress > 0 && ear.progress < 0.99;
  return <p role="status">{busy ? `Téléchargement : ${Math.round(ear.progress * 100)} %` : "Préparation de l'écoute…"}</p>;
}
