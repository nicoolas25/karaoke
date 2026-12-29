import { useEffect, useState } from "react";
import { loadThemes, type Entry, type Themes } from "./entries";
import { FillOption, type Fill } from "./FillOption";
import { AddIcon, BackIcon, CloseIcon, DeleteIcon, MatchIcon, OkIcon, SaveIcon, SingIcon } from "./icons";
import {
  boardOf,
  chooseSong,
  FINAL,
  MAX_PLAYERS,
  newMatch,
  phaseOf,
  playerOf,
  pointsOf,
  ranking,
  sameOrder,
  startOrder,
  toResult,
  totals,
  winners,
  type Match,
  type Result,
} from "./match";
import { euros } from "./MatchSong";
import { LEVELS } from "./points";
import { keyOf, syncOf, type Song, type Sync } from "./songs";
import { Synced } from "./Synced";
import { normalize } from "./text";

type Props = {
  match: Match | null;
  results: Result[];
  entries: Entry[];
  songs: Song[];
  onMatch: (match: Match | null) => void;
  onResults: (results: Result[]) => void;
  onSing: (match: Match) => void;
  /** Thème touché, dont on montre les deux chansons. */
  open?: number;
  onOpen: (cell: number) => void;
  onBack: () => void;
  fill: Fill;
};

const and = new Intl.ListFormat("fr", { type: "conjunction" });
const split = (song: string) => {
  const cut = song.lastIndexOf("|");
  return { title: song.slice(0, cut), artist: song.slice(cut + 1) };
};
const wordsOf = (points: number) => {
  const [min, max] = LEVELS.find((l) => l.points === points)!.words;
  return min === max ? `${min} mots` : `${min} ou ${max} mots`;
};

const FILL = "Remplir les mots avec la voix du joueur";

/** Match à plusieurs : préparation, tableau des thèmes, résultats. */
export function MatchPage(props: Props) {
  return (
    <main className="home match">
      {props.match ? <Running {...props} match={props.match} /> : <Lobby {...props} />}
    </main>
  );
}

function Lobby({ results, entries, fill, onMatch, onResults }: Props) {
  const last = results.toSorted((a, b) => b.date - a.date)[0];
  const known = ranking(results);
  const [names, setNames] = useState(last?.players ?? ["", ""]);
  const [songsEach, setSongsEach] = useState(2);
  const [famous, setFamous] = useState(true);
  const [final, setFinal] = useState(true);
  /** Rang du joueur dont les tours comptent dans les progrès. */
  const [me, setMe] = useState<number>();
  const [themes, setThemes] = useState<Themes>();
  const [error, setError] = useState("");
  useEffect(() => {
    loadThemes()
      .then(setThemes)
      .catch(() => setError("Les thèmes ne se chargent pas. Vérifiez votre connexion."));
  }, []);
  const change = (i: number, name: string) => setNames(names.map((n, k) => (k === i ? name : n)));
  const players = names.map((n, i) => n.trim() || `Joueur ${i + 1}`);
  const twice = new Set(players.map((p) => normalize(p) || p)).size < players.length;

  return (
    <>
      <h2>Match à plusieurs</h2>
      <form
        className="add"
        onSubmit={(e) => {
          e.preventDefault();
          const recent = results.slice(-5).flatMap((r) => [...r.turns.map((t) => t.song), r.same]);
          const order = startOrder(players, results);
          const next = newMatch(entries, { players: order, songsEach, known: famous, final, themes: themes! }, recent);
          onMatch(me === undefined ? next : { ...next, me: order.indexOf(players[me]) });
        }}
      >
        <datalist id="players">
          {known.map((p) => (
            <option key={p.name} value={p.name} />
          ))}
        </datalist>
        {names.map((name, i) => (
          <div key={i} className="row players">
            <input
              aria-label={`Nom du joueur ${i + 1}`}
              placeholder={`Joueur ${i + 1}`}
              list="players"
              maxLength={20}
              autoComplete="off"
              value={name}
              onChange={(e) => change(i, e.target.value)}
            />
            {names.length > 2 && (
              <button
                type="button"
                className="quiet"
                aria-label={`Retirer ${players[i]}`}
                onClick={() => {
                  setNames(names.filter((_, k) => k !== i));
                  setMe(undefined);
                }}
              >
                <CloseIcon />
              </button>
            )}
          </div>
        ))}
        {names.length < MAX_PLAYERS && (
          <button type="button" onClick={() => setNames([...names, ""])}>
            <AddIcon /> Ajouter un joueur
          </button>
        )}
        <fieldset className="moments three">
          <legend>Chansons par joueur</legend>
          {[1, 2, 3].map((n) => (
            <button key={n} type="button" aria-pressed={n === songsEach} onClick={() => setSongsEach(n)}>
              {n}
            </button>
          ))}
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={famous} onChange={(e) => setFamous(e.target.checked)} />
          Seulement les chansons les plus connues
        </label>
        <label className="check">
          <input type="checkbox" checked={final} onChange={(e) => setFinal(e.target.checked)} />
          Finale pour le vainqueur
        </label>
        <FillOption fill={fill} label={FILL} />
        <label>
          Compter dans mes progrès
          <select value={me ?? ""} onChange={(e) => setMe(e.target.value === "" ? undefined : Number(e.target.value))}>
            <option value="">Personne</option>
            {players.map((p, i) => (
              <option key={i} value={i}>
                Les tours de {p}
              </option>
            ))}
          </select>
        </label>
        {twice && <p className="error">Deux joueurs ont le même nom.</p>}
        {error && <p className="error">{error}</p>}
        <button className="main" disabled={!themes || twice}>
          <MatchIcon /> Commencer le match
        </button>
      </form>
      <HowTo />
      {known.length > 0 && (
        <section>
          <h3>Joueurs</h3>
          <div className="scroll">
            <table className="ranking">
              <thead>
                <tr>
                  <th scope="col">Nom</th>
                  <th scope="col">Victoires</th>
                  <th scope="col">Réussite</th>
                  <th scope="col">Gains</th>
                </tr>
              </thead>
              <tbody>
                {known.map((p) => (
                  <tr key={p.name}>
                    <th scope="row">{p.name}</th>
                    <td>
                      {p.wins} sur {p.matches}
                    </td>
                    <td>{p.songs ? `${Math.round((100 * p.right) / p.songs)} %` : "–"}</td>
                    <td>{euros(p.gain)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {results.length > 0 && (
        <section className="past">
          <h3>Matchs précédents</h3>
          {results
            .toSorted((a, b) => b.date - a.date)
            .map((r) => (
              <details key={r.date}>
                <summary>
                  {new Date(r.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} :{" "}
                  {r.players.map((p, i) => `${p} ${r.scores[i] + r.words[i]}`).join(", ")}
                </summary>
                <Summary result={r} />
                <button
                  className="quiet danger"
                  onClick={() => confirm("Supprimer ce match ?") && onResults(results.filter((o) => o !== r))}
                >
                  <DeleteIcon /> Supprimer ce match
                </button>
              </details>
            ))}
        </section>
      )}
    </>
  );
}

function Running(props: Props & { match: Match }) {
  const { match, results, entries, songs, onMatch, onResults, onSing, open, onOpen, onBack, fill } = props;
  const syncOfSong = (song: string) =>
    syncOf(
      entries.find((e) => keyOf(e) === song),
      songs.find((s) => keyOf(s) === song),
    );
  const phase = phaseOf(match);
  const player = playerOf(match);
  const name = match.players[player];
  const board = match.boards[boardOf(match)];
  const done = phase === "end" || phase === "over";
  const finish = () => {
    onResults([...results.filter((r) => r.date !== match.date), toResult(match)]);
    onMatch(null);
  };
  return (
    <>
      <Scores match={match} current={done ? undefined : player} />

      {phase === "themes" && match.pending && (
        <>
          <h2>À {name} de chanter</h2>
          <SongCard song={match.pending.song} sync={syncOfSong(match.pending.song)} />
          <p>
            {board[match.pending.cell].points} points, {wordsOf(board[match.pending.cell].points)} à trouver.
          </p>
          <button className="main" disabled={!entries.length} onClick={() => onSing(match)}>
            <SingIcon /> Chanter
          </button>
        </>
      )}

      {phase === "themes" && !match.pending && open === undefined && (
        <>
          <h2>{name}, choisissez un thème</h2>
          <div className="board">
            {board.map((cell, i) => (
              <button key={cell.theme} className="theme" disabled={cell.taken} onClick={() => onOpen(i)}>
                {cell.theme}
                <small>{wordsOf(cell.points)}</small>
                <b aria-label={`${cell.points} points`}>{cell.points}</b>
              </button>
            ))}
          </div>
        </>
      )}

      {phase === "themes" && !match.pending && open !== undefined && (
        <>
          <h2>{board[open].theme}</h2>
          <p>
            {name}, choisissez une chanson pour {board[open].points} points.
          </p>
          {board[open].songs.map((song) => (
            <SongCard
              key={song}
              song={song}
              sync={syncOfSong(song)}
              onClick={() => onSing(chooseSong(match, open, song))}
            />
          ))}
          <button onClick={onBack}>
            <BackIcon /> Choisir un autre thème
          </button>
        </>
      )}

      {phase === "same" && (
        <>
          <h2>La même chanson</h2>
          {match.same.scores.every((s) => s === null) ? (
            <p>
              Tout le monde chante la même chanson de mémoire, un point par mot, jusqu'à la première erreur. {name}{" "}
              commence.{" "}
              {and.format(
                sameOrder(match)
                  .slice(1)
                  .map((p) => match.players[p]),
              )}
              , sortez de la pièce ou mettez un casque !
            </p>
          ) : (
            <p>Au tour de {name}. Ceux qui n'ont pas encore chanté restent à l'écart.</p>
          )}
          <button className="main" disabled={!entries.length} onClick={() => onSing(match)}>
            <SingIcon /> Faire chanter {name}
          </button>
        </>
      )}

      {phase === "over" && (
        <>
          <Winner match={match} />
          <h3>La finale</h3>
          <p>
            {FINAL.length} paliers, de {euros(FINAL[0].gain)} à {euros(FINAL.at(-1)!.gain)}. On peut s'arrêter après
            chacun ; une erreur fait tout perdre.
          </p>
          {winners(match).map((p) => (
            <section key={p} className="add">
              <p>{match.players[p]}, choisissez votre chanson :</p>
              {match.final!.songs.map((song) => (
                <SongCard
                  key={song}
                  song={song}
                  sync={syncOfSong(song)}
                  onClick={() => onSing({ ...match, final: { ...match.final!, song, player: p } })}
                />
              ))}
            </section>
          ))}
          <button onClick={finish}>
            <OkIcon /> Terminer sans finale
          </button>
        </>
      )}

      {phase === "final" && (
        <>
          <h2>Finale de {name}</h2>
          <SongCard song={match.final!.song!} sync={syncOfSong(match.final!.song!)} />
          <button className="main" disabled={!entries.length} onClick={() => onSing(match)}>
            <SingIcon /> {match.final!.level ? "Reprendre" : "Chanter"}
          </button>
        </>
      )}

      {phase === "end" && (
        <>
          <Winner match={match} />
          <Summary result={toResult(match)} />
          <button className="main" onClick={finish}>
            <SaveIcon /> Enregistrer le match
          </button>
        </>
      )}

      {/* « La même chanson » n'a pas de mots à remplir. */}
      {phase !== "end" && phase !== "same" && <FillOption fill={fill} label={FILL} />}

      {phase !== "end" && (
        <button
          className="quiet danger"
          onClick={() => confirm("Abandonner ce match ? Il ne sera pas gardé.") && onMatch(null)}
        >
          <DeleteIcon /> Abandonner le match
        </button>
      )}
    </>
  );
}

const Scores = ({ match, current }: { match: Match; current?: number }) => (
  <ul className="scores" aria-label="Scores">
    {totals(match).map((n, p) => (
      <li key={p} aria-current={p === current || undefined}>
        <span>{match.players[p]}</span>
        <b>{n}</b>
      </li>
    ))}
  </ul>
);

function Winner({ match }: { match: Match }) {
  const names = winners(match).map((p) => match.players[p]);
  const gain = match.final?.gain;
  return (
    <h2 role="status">
      {names.length > 1 ? `Égalité entre ${and.format(names)} !` : `${names[0]} gagne le match !`}
      {gain ? ` ${euros(gain)} en finale.` : ""}
    </h2>
  );
}

function SongCard({ song, sync, onClick }: { song: string; sync?: Sync; onClick?: () => void }) {
  const { title, artist } = split(song);
  const content = (
    <>
      <strong>{title}</strong>
      <span>{artist}</span>
      <Synced sync={sync} />
    </>
  );
  return onClick ? (
    <button className="card" onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="card">{content}</div>
  );
}

const Summary = ({ result: r }: { result: Result }) => (
  <ul className="summary">
    {r.turns.map((t, i) => (
      <li key={i}>
        {r.players[t.player]} : {split(t.song).title} ({t.theme}),{" "}
        <strong>{t.won ? `${t.points} points` : "raté"}</strong>
      </li>
    ))}
    <li>
      La même chanson, {split(r.same).title} :{" "}
      <strong>{r.players.map((p, i) => `${p} ${r.words[i]}`).join(", ")}</strong>
    </li>
    {r.final && (
      <li>
        Finale de {r.players[r.final.player]}, {split(r.final.song).title} : <strong>{euros(r.final.gain)}</strong>
      </li>
    )}
  </ul>
);

const HowTo = () => (
  <details>
    <summary>Comment ça se joue ?</summary>
    <div className="help">
      <ul>
        <li>Le dernier vainqueur commence. Sinon, l'ordre est tiré au sort.</li>
        <li>
          À tour de rôle, choisissez un thème, puis une de ses deux chansons. Plus il rapporte de points, plus il manque
          de mots : {LEVELS.map((l) => `${wordsOf(l.points)} pour ${l.points} points`).join(", ")}. Il faut tout
          trouver, au mot près.
        </li>
        <li>À deux, vous partagez cinq thèmes, comme dans l'émission. À partir de trois, chacun a ses cinq thèmes.</li>
        <li>
          La même chanson : chacun la chante à son tour, sans avoir entendu les autres. La vidéo joue le début, puis il
          faut chanter toute la suite de mémoire. Un point par mot, jusqu'à la première erreur. Les autres font
          l'arbitre.
        </li>
        <li>
          En finale, le vainqueur monte cinq paliers, de {euros(1000)} à {euros(20000)}. Il peut demander les initiales
          une fois.
        </li>
        <li>Vos règles de « Choix des passages » (dans Réglages) s'appliquent aux thèmes et à la finale.</li>
        <li>Vous pouvez taper votre réponse, ou la chanter et laisser les autres juger.</li>
        <li>
          Avec « {FILL} », le site écrit ce qu'il entend après la coupure. Corrigez avant de bloquer les paroles : il se
          trompe parfois, et il écrit aussi ce que soufflent les autres joueurs.
        </li>
        <li>
          Les thèmes et leurs paires de chansons sont ceux de l'émission depuis 2007, d'après le{" "}
          <a href="https://n-oubliez-pas-les-paroles.fandom.com/fr/">wiki NOPLP</a> (CC BY-SA).
        </li>
      </ul>
    </div>
  </details>
);
