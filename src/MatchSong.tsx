import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { aimAt } from "./aim";
import type { Play } from "./history";
import { analyse } from "./structure";
import { Cut } from "./Cut";
import type { Entry } from "./entries";
import type { Ear } from "./listen";
import { reviewGap, type Gap } from "./game";
import { BackIcon, DrawIcon, NextIcon, OkIcon, RetryIcon, SingIcon, SyncIcon } from "./icons";
import {
  boardOf,
  endLevel,
  endSame,
  endTurn,
  FINAL,
  finalAims,
  markSeen,
  openLine,
  phaseOf,
  playerOf,
  stopFinal,
  themeGap,
  toBeat,
  type Match,
} from "./match";
import { MatchSync } from "./MatchSync";
import { seconds } from "./Offset";
import { prepare } from "./restore";
import type { Rules } from "./rules";
import { keyOf, syncOf, type Song } from "./songs";
import { Synced } from "./Synced";
import type { Tv } from "./tv";
import { TvButtons } from "./TvControls";
import { toWords } from "./text";
import { sameLine } from "./wiki";
import { euros } from "./points";
import { WholeSong } from "./WholeSong";
import { VideoTrouble } from "./VideoTrouble";
import { useYouTube } from "./youtube";

type Props = {
  match: Match;
  entries: Entry[];
  songs: Song[];
  rules: Rules;
  tv: Tv;
  demo: boolean;
  /** Pré-remplit la réponse avec ce qui est chanté. */
  ear?: Ear;
  /** Reconnaissance vocale, même si on ne remplit pas les réponses avec elle. */
  voice: Ear;
  /** Tour du joueur dont les progrès sont suivis. */
  onPlay: (play: Play) => void;
  /** Oublie une partie notée, quand le tour est rejoué. */
  onForget: (date: number) => void;
  /** Garde le calage de la chanson. */
  onSave: (song: Song) => void;
  onMatch: (match: Match) => void;
  /** La chanson ne marche pas : une autre la remplace. */
  onSwap: (song: string) => void;
  onBack: () => void;
};

/** Chanson à chanter maintenant, d'après l'avancement du match. */
export const songOf = (m: Match) => {
  const phase = phaseOf(m);
  return phase === "themes" ? m.pending?.song : phase === "same" ? m.same.song : m.final?.song;
};

/** Le tour d'un joueur, du lancement de la chanson au résultat ; `board` quand il n'y a rien à chanter. */
export function MatchSong({ board, ...props }: Props & { board: ReactNode }) {
  // Le résultat reste affiché après avoir été noté dans le match.
  const [start, setStart] = useState(props.match);
  const key = songOf(start);
  if (!key) return board;
  const entry = props.entries.find((e) => keyOf(e) === key);
  return entry ? (
    <Singing {...props} start={start} onStart={setStart} entry={entry} />
  ) : (
    <Unfit onSwap={() => props.onSwap(key)} />
  );
}

type SingingProps = Props & { start: Match; onStart: (match: Match) => void; entry: Entry };

function Singing(props: SingingProps) {
  const { start, onStart, entry, songs, tv, demo, onMatch, onForget, onSave, onSwap, onBack } = props;
  const key = keyOf(entry);
  const owned = songs.find((s) => keyOf(s) === key);
  const id = owned?.videoId ?? entry.video!;
  const yt = useYouTube(id);
  const [song, setSong] = useState<Song | null>();
  const [step, setStep] = useState<"ready" | "sync" | "sing">(
    // Déjà calée : on chante tout de suite.
    syncOf(entry, owned) === "sûr" ? "sing" : "ready",
  );
  /** Chaque essai repart de zéro. */
  const [round, setRound] = useState(0);
  /** Les mots cachés ont pu être entendus ou vus : rejouer demande une autre coupure. */
  const [seen, setSeen] = useState(false);
  /** Date de la partie notée dans les progrès pendant ce tour. */
  const noted = useRef(0);
  /** Match à reprendre pour rejouer ce tour. */
  const again = useRef<(seen: boolean) => Match>(() => start);

  const setOffset = (offset: number) => {
    const next = { ...song!, offset, saved: Date.now() };
    setSong(next);
    onSave(next);
  };
  const restart = (next: Match, step: "sync" | "sing") => {
    onMatch(next);
    onStart(next);
    setSeen(false);
    setRound(round + 1);
    setStep(step);
  };
  const retry = (step: "sync" | "sing") => {
    if (noted.current) onForget(noted.current);
    noted.current = 0;
    restart(again.current(seen), step);
  };
  const synced = (heard: number) => {
    const { lines, offset } = song!;
    // Même sans rien changer, le calage est vérifié.
    setOffset(offset);
    const line = lines.findIndex((l) => l.t + offset > heard);
    restart(markSeen(start, key, line < 0 ? lines.length : line), "sing");
  };

  useEffect(() => {
    let alive = true;
    prepare(entry, owned)
      .then((s) => alive && setSong(s))
      .catch(() => alive && setSong(null));
    return () => {
      alive = false;
    };
  }, []);

  // Une chanson déjà chantée, par ce joueur ou un autre, ne change plus.
  const { pending, same, final } = props.match;
  const phase = phaseOf(start);
  const fixed =
    phase === "themes"
      ? !pending
      : phase === "same"
        ? same.scores.some((s) => s !== null)
        : !!final?.level || final?.gain !== undefined;
  return (
    <main className="stage">
      <nav className="row">
        <button className="quiet" onClick={onBack}>
          <BackIcon /> Tableau
        </button>
        {/* Un thème ou une finale engagent le joueur : on ne change que d'une chanson injouable. */}
        {!fixed && (phase === "same" || yt.refused || yt.stuck) && (
          <button className="quiet" onClick={() => onSwap(key)}>
            <DrawIcon /> Remplacer la chanson
          </button>
        )}
        <TvButtons tv={tv} />
        {demo && start.me !== undefined && <span className="demo">Démo : ne compte pas</span>}
      </nav>
      <div className="player" ref={yt.host} />
      <VideoTrouble yt={yt} />
      {song && yt.ready ? (
        step === "sing" ? (
          <>
            <Task
              key={round}
              {...props}
              song={song}
              yt={yt}
              noted={noted}
              again={again}
              onSeen={() => setSeen(true)}
              onNext={() => {
                noted.current = 0;
                setSeen(false);
              }}
            />
            <div className="row tools" role="group" aria-label="Calage des paroles">
              <button className="quiet" aria-label="Paroles plus tôt" onClick={() => setOffset(song.offset - 0.1)}>
                −
              </button>
              <span>Paroles {seconds(song.offset)}</span>
              <button className="quiet" aria-label="Paroles plus tard" onClick={() => setOffset(song.offset + 0.1)}>
                +
              </button>
              {syncOf(entry, song) !== "sûr" && (
                <button className="quiet" onClick={() => setOffset(song.offset)}>
                  <OkIcon /> Le calage est bon
                </button>
              )}
              <button className="quiet" onClick={() => retry("sing")}>
                <RetryIcon /> {seen ? "Rejouer autrement" : "Recommencer"}
              </button>
              <button className="quiet" onClick={() => retry("sync")}>
                <SyncIcon /> Recaler
              </button>
            </div>
          </>
        ) : step === "sync" ? (
          <MatchSync song={song} yt={yt} onOffset={setOffset} onDone={synced} />
        ) : (
          <section className="lyrics">
            <h2>{start.players[playerOf(start)]}, à vous !</h2>
            <div className="card">
              <strong>{entry.title}</strong>
              <span>{entry.artist}</span>
              <Synced sync={syncOf(entry, song)} />
            </div>
            <button className="main" onClick={() => setStep("sing")}>
              <SingIcon /> Chanter
            </button>
            <button onClick={() => setStep("sync")}>
              <SyncIcon /> Caler les paroles d'abord
            </button>
          </section>
        )
      ) : song === null ? (
        <section className="lyrics">
          <p className="error">Les paroles de « {entry.title} » ne se chargent pas.</p>
          {!fixed && (
            <button className="main" onClick={() => onSwap(key)}>
              <DrawIcon /> Prendre une autre chanson
            </button>
          )}
        </section>
      ) : (
        <p role="status">Chargement de la chanson…</p>
      )}
    </main>
  );
}

type TaskProps = Props & {
  start: Match;
  song: Song;
  yt: ReturnType<typeof useYouTube>;
  noted: RefObject<number>;
  again: RefObject<(seen: boolean) => Match>;
  onSeen: () => void;
  /** Un nouveau palier commence. */
  onNext: () => void;
};

function Task({ start, ...props }: TaskProps) {
  const phase = phaseOf(start);
  const { song, noted, onPlay } = props;
  /** Note la coupure dans les progrès, si c'est le tour de « moi ». */
  const note = (gap: Gap, { marks, hint }: { marks: boolean[]; hint: boolean }) => {
    if (playerOf(start) !== start.me) return;
    noted.current = Date.now();
    onPlay({
      date: noted.current,
      song: keyOf(song),
      video: song.videoId,
      right: marks.filter(Boolean).length,
      total: marks.length,
      hint: hint || undefined,
      aim: aimAt(gap.line, gap.from, gap.words),
      kind: analyse(song.lines)[gap.line] ?? undefined,
    });
  };
  if (phase === "themes") return <Theme {...props} start={start} note={note} />;
  if (phase === "same") return <Same {...props} start={start} />;
  return <Final {...props} start={start} note={note} />;
}

type CutProps = TaskProps & { note: (gap: Gap, result: { marks: boolean[]; hint: boolean }) => void };

function Theme({ start, note, song, yt, rules, tv, ear, again, onSeen, onMatch, onSwap, onBack }: CutProps) {
  const { pending, players } = start;
  const { points, theme } = start.boards[boardOf(start)][pending!.cell];
  const player = players[playerOf(start)];
  const [gap] = useState(() => {
    const open = openLine(start, pending!.song, song.lines);
    const old = pending!.aim && reviewGap(song.lines, pending!.aim);
    return old && (old.line >= open || start.seen?.song !== pending!.song)
      ? old
      : themeGap(song.lines, points, song.asked, rules, open);
  });
  again.current = (seen) =>
    gap && seen
      ? markSeen({ ...start, pending: { ...pending!, aim: undefined } }, pending!.song, gap.line + gap.spans)
      : { ...start, pending: { ...pending!, aim: gap ? aimAt(gap.line, gap.from, gap.words) : undefined } };
  useEffect(() => {
    // Revenir en arrière puis relancer la chanson ne change pas la coupure.
    if (gap) onMatch({ ...start, pending: { ...pending!, aim: aimAt(gap.line, gap.from, gap.words) } });
  }, []);
  if (!gap) return <Unfit onSwap={() => onSwap(pending!.song)} />;
  return (
    <Cut
      song={song}
      yt={yt}
      gap={gap}
      from={-song.offset}
      lead={rules.lead}
      points={points}
      hint={false}
      singer={player}
      ear={ear}
      tv={tv.on}
      onStop={onSeen}
      onResult={(result) => {
        note(gap, result);
        onMatch(endTurn(start, result.won));
      }}
      title={({ won }) => (won ? `${points} points pour ${player} !` : `Pas de points pour ${player}.`)}
      why={`${theme}, ${gap.words.length} mots manquants.`}
    >
      <button className="main" onClick={onBack}>
        <NextIcon /> Continuer
      </button>
    </Cut>
  );
}

function Same({ start, song, yt, voice, again, onMatch, onSwap, onBack }: TaskProps) {
  const { same } = start;
  // Tout le monde part de la même ligne : celle du premier à chanter.
  const from = same.scores.every((s) => s === null)
    ? openLine(start, same.song, song.lines, sameLine(song.lines, song.cut))
    : (same.from ?? 0);
  again.current = () => start;
  const player = playerOf(start);
  const total = song.lines.slice(from).reduce((sum, l) => sum + toWords(l.text).length, 0);
  if (!total) return <Unfit onSwap={() => onSwap(same.song)} />;
  return (
    <WholeSong
      song={song}
      yt={yt}
      ear={voice}
      turn={{
        player: start.players[player],
        from,
        goal: toBeat(start, player),
        onDone: (words) => {
          onMatch(endSame({ ...start, same: { ...same, total, from } }, player, words));
          onBack();
        },
      }}
    />
  );
}

function Final({ start, note, song, yt, rules, tv, ear, again, onSeen, onNext, onMatch, onSwap, onBack }: CutProps) {
  const [match, setMatch] = useState(() => {
    const { aims, level } = start.final!;
    const open = openLine(start, start.final!.song!, song.lines);
    const heard = !level && start.seen?.song === start.final!.song && aims?.[0] && aims[0].line < open;
    return { ...start, final: { ...start.final!, aims: aims && !heard ? aims : finalAims(song.lines, rules, open) } };
  });
  /** Le match au début du palier. */
  const [before, setBefore] = useState(match);
  const change = (next: Match) => {
    setMatch(next as typeof match);
    onMatch(next);
  };
  useEffect(() => onMatch(match), []);
  /** Palier en train d'être chanté ; il reste affiché avec son résultat. */
  const [level, setLevel] = useState(match.final.level);
  const { aims, hint } = match.final;
  const key = start.final!.song!;
  const gap = aims[level] && reviewGap(song.lines, aims[level]);
  if (!gap) return <Unfit onSwap={() => onSwap(start.final!.song!)} />;
  const { gain } = FINAL[level];
  const next = level + 1 < aims.length ? FINAL[level + 1] : undefined;
  const last = level > 0 ? reviewGap(song.lines, aims[level - 1]) : null;
  again.current = (seen) => {
    if (!seen) return before;
    const kept = aims.slice(0, level);
    const fresh = [gap.line + gap.spans, (last?.line ?? openLine(start, key, song.lines) - 1) + 1]
      .map((open) => finalAims(song.lines, rules, open, kept))
      .find((list) => list.length > level);
    return { ...before, final: { ...before.final, aims: fresh ?? aims } };
  };
  const player = match.players[playerOf(match)];
  return (
    <Cut
      key={level}
      song={song}
      yt={yt}
      gap={gap}
      next={(aims[level + 1] && reviewGap(song.lines, aims[level + 1])) || undefined}
      // La musique reprend sur le passage qu'on vient de trouver.
      from={last ? last.t - 2 : -song.offset}
      lead={rules.lead}
      points={euros(gain)}
      hint={!hint}
      hintLabel="Initiales (une seule fois)"
      singer={player}
      ear={ear}
      tv={tv.on}
      onStop={onSeen}
      onResult={(result) => {
        note(gap, result);
        change(endLevel(match, result.won, result.hint));
      }}
      title={({ won }) => (won ? `${player} a ${euros(gain)} !` : `Perdu : ${player} repart sans rien.`)}
      why={
        match.final.gain === undefined && next
          ? `Pour ${euros(next.gain)} : ${next.words[0]} à ${next.words[1]} mots. Une erreur fait tout perdre.`
          : undefined
      }
    >
      {match.final.gain === undefined && next ? (
        <>
          <button
            onClick={() => {
              change(stopFinal(match));
              onBack();
            }}
          >
            <OkIcon /> S'arrêter avec {euros(gain)}
          </button>
          <button
            className="main"
            onClick={() => {
              setBefore(match);
              onNext();
              setLevel(level + 1);
            }}
          >
            <NextIcon /> Continuer
          </button>
        </>
      ) : (
        <button className="main" onClick={onBack}>
          <NextIcon /> Voir le résultat
        </button>
      )}
    </Cut>
  );
}

const Unfit = ({ onSwap }: { onSwap: () => void }) => (
  <section className="lyrics">
    <p className="error">Cette chanson n'a pas assez de paroles pour ce tour.</p>
    <button className="main" onClick={onSwap}>
      <DrawIcon /> Prendre une autre chanson
    </button>
  </section>
);
