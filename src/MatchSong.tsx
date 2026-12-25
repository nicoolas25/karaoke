import { useEffect, useState, type ReactNode } from "react";
import { aimAt } from "./aim";
import type { Play } from "./history";
import { analyse } from "./structure";
import { Cut } from "./Cut";
import type { Entry } from "./entries";
import { reviewGap, type Gap } from "./game";
import {
  boardOf,
  endLevel,
  endSame,
  endTurn,
  FINAL,
  finalAims,
  phaseOf,
  playerOf,
  sameHoles,
  stopFinal,
  themeGap,
  toBeat,
  type Match,
} from "./match";
import { prepare } from "./restore";
import type { Rules } from "./rules";
import { SameSong } from "./SameSong";
import { keyOf, type Song } from "./songs";
import type { Tv } from "./tv";
import { TvButtons } from "./TvControls";
import { useYouTube } from "./youtube";

type Props = {
  match: Match;
  entries: Entry[];
  songs: Song[];
  rules: Rules;
  tv: Tv;
  demo: boolean;
  /** Tour du joueur dont les progrès sont suivis. */
  onPlay: (play: Play) => void;
  onMatch: (match: Match) => void;
  /** La chanson ne marche pas : une autre la remplace. */
  onSwap: (song: string) => void;
  onBack: () => void;
};

export const euros = (n: number) => `${n.toLocaleString("fr-FR")} €`;

/** Chanson à chanter maintenant, d'après l'avancement du match. */
export const songOf = (m: Match) => {
  const phase = phaseOf(m);
  return phase === "themes" ? m.pending?.song : phase === "same" ? m.same.song : m.final?.song;
};

/** Le tour d'un joueur, du lancement de la chanson au résultat ; `board` quand il n'y a rien à chanter. */
export function MatchSong({ board, ...props }: Props & { board: ReactNode }) {
  // Le résultat reste affiché après avoir été noté dans le match.
  const [start] = useState(props.match);
  const key = songOf(start);
  if (!key) return board;
  const entry = props.entries.find((e) => keyOf(e) === key);
  return entry ? <Singing {...props} start={start} entry={entry} /> : <Unfit onSwap={() => props.onSwap(key)} />;
}

function Singing(props: Props & { start: Match; entry: Entry }) {
  const { start, entry, songs, tv, demo, onSwap, onBack } = props;
  const key = keyOf(entry);
  const owned = songs.find((s) => keyOf(s) === key);
  const id = owned?.videoId ?? entry.video!;
  const yt = useYouTube(id);
  const [song, setSong] = useState<Song | null>();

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
          ← Tableau
        </button>
        {!fixed && (
          <button className="quiet" onClick={() => onSwap(key)}>
            Remplacer la chanson
          </button>
        )}
        <TvButtons tv={tv} />
        {demo && start.me !== undefined && <span className="demo">Démo : ne compte pas</span>}
      </nav>
      <div className="player" ref={yt.host} />
      {yt.error && <p className="error">{yt.error}</p>}
      {song && yt.ready ? (
        <Task {...props} song={song} yt={yt} />
      ) : song === null ? (
        <section className="lyrics">
          <p className="error">Les paroles de « {entry.title} » ne se chargent pas.</p>
          {!fixed && (
            <button className="main" onClick={() => onSwap(key)}>
              Prendre une autre chanson
            </button>
          )}
        </section>
      ) : (
        <p role="status">Chargement de la chanson…</p>
      )}
    </main>
  );
}

type TaskProps = Props & { start: Match; song: Song; yt: ReturnType<typeof useYouTube> };

function Task({ start, ...props }: TaskProps) {
  const phase = phaseOf(start);
  const { song, onPlay } = props;
  /** Note la coupure dans les progrès, si c'est le tour de « moi ». */
  const note = (gap: Gap, { marks, hint }: { marks: boolean[]; hint: boolean }) => {
    if (playerOf(start) !== start.me) return;
    onPlay({
      date: Date.now(),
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

function Theme({ start, note, song, yt, rules, tv, onMatch, onSwap, onBack }: CutProps) {
  const { pending, players } = start;
  const { points, theme } = start.boards[boardOf(start)][pending!.cell];
  const player = players[playerOf(start)];
  const [gap] = useState(
    () => (pending!.aim && reviewGap(song.lines, pending!.aim)) || themeGap(song.lines, points, song.asked, rules),
  );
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
      aloud
      tv={tv.on}
      onResult={(result) => {
        note(gap, result);
        onMatch(endTurn(start, result.won));
      }}
      title={({ won }) => (won ? `${points} points pour ${player} !` : `Pas de points pour ${player}.`)}
      why={`${theme}, ${gap.words.length} mots manquants.`}
    >
      <button className="main" onClick={onBack}>
        Continuer
      </button>
    </Cut>
  );
}

function Same({ start, song, yt, onMatch, onSwap, onBack }: TaskProps) {
  const [holes] = useState(() => sameHoles(song.lines));
  const player = playerOf(start);
  if (!holes.length) return <Unfit onSwap={() => onSwap(start.same.song)} />;
  const total = holes.reduce((sum, h) => sum + h.words.length, 0);
  return (
    <SameSong
      song={song}
      holes={holes}
      yt={yt}
      player={start.players[player]}
      goal={toBeat(start, player)}
      onDone={(words) => {
        onMatch(endSame({ ...start, same: { ...start.same, total } }, player, words));
        onBack();
      }}
    />
  );
}

function Final({ start, note, song, yt, rules, tv, onMatch, onSwap, onBack }: CutProps) {
  const [match, setMatch] = useState(() => {
    const aims = start.final!.aims ?? finalAims(song.lines, rules);
    return { ...start, final: { ...start.final!, aims } };
  });
  const change = (next: Match) => {
    setMatch(next as typeof match);
    onMatch(next);
  };
  useEffect(() => onMatch(match), []);
  /** Palier en train d'être chanté ; il reste affiché avec son résultat. */
  const [level, setLevel] = useState(match.final.level);
  const { aims, hint } = match.final;
  const gap = aims[level] && reviewGap(song.lines, aims[level]);
  if (!gap) return <Unfit onSwap={() => onSwap(start.final!.song!)} />;
  const { gain } = FINAL[level];
  const next = level + 1 < aims.length ? FINAL[level + 1] : undefined;
  const before = level > 0 ? reviewGap(song.lines, aims[level - 1]) : null;
  const player = match.players[playerOf(match)];
  return (
    <Cut
      key={level}
      song={song}
      yt={yt}
      gap={gap}
      // La musique reprend sur le passage qu'on vient de trouver.
      from={before ? before.t - 2 : -song.offset}
      lead={rules.lead}
      points={euros(gain)}
      hint={!hint}
      hintLabel="Initiales (une seule fois)"
      aloud
      tv={tv.on}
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
            S'arrêter avec {euros(gain)}
          </button>
          <button className="main" onClick={() => setLevel(level + 1)}>
            Continuer
          </button>
        </>
      ) : (
        <button className="main" onClick={onBack}>
          Voir le résultat
        </button>
      )}
    </Cut>
  );
}

const Unfit = ({ onSwap }: { onSwap: () => void }) => (
  <section className="lyrics">
    <p className="error">Cette chanson n'a pas assez de paroles pour ce tour.</p>
    <button className="main" onClick={onSwap}>
      Prendre une autre chanson
    </button>
  </section>
);
