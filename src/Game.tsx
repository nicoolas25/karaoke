import { useEffect, useRef, useState } from "react";
import { aimAt } from "./aim";
import { Cut } from "./Cut";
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
import { RULES, type Rules } from "./rules";
import { Synced } from "./Synced";
import { Structure } from "./Structure";
import type { Song, Sync } from "./songs";
import { analyse } from "./structure";
import type { Settings, Step } from "./url";
import { wikiUrl } from "./wiki";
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

export function Game({
  song: saved,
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
  // Au choix : le texte de l'émission ou celui des paroles synchronisées.
  const song: Song = saved.plain
    ? { ...saved, lines: saved.lines.map(({ t, text, lrc }) => ({ t, text: lrc ?? text })) }
    : saved;
  const { size, moment, short } = settings;
  const set = (change: Partial<Settings>) => onSettings({ ...settings, ...change });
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
    return <WholeSong song={song} shown={rules.shown} yt={yt} onPlay={onPlay} onBack={onBack} />;

  if (step !== "play" || !gap) {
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
          <Synced sync={sync} />
          {stats && <small>{describe(stats)}</small>}
        </div>
        {sync !== "sûr" && <button onClick={() => onSave({ ...saved, saved: Date.now() })}>Le calage est bon</button>}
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
              disabled={p !== passage && !inPassage(p)}
              onClick={() => set({ passage: p })}
            >
              {PASSAGES[p]}
            </button>
          ))}
        </fieldset>
        <Structure lines={lines} places={places} moment={moment} />
        <button onClick={onRules}>Régler le choix des passages</button>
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

  const points = gap.words.length * POINTS_PER_WORD;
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
        Rejouer
      </button>
      <button onClick={onBack}>{aim ? "Retour à la révision" : "Changer les réglages"}</button>
      {onNext && (
        <button className="main" onClick={onNext}>
          Passage suivant
        </button>
      )}
    </Cut>
  );
}
