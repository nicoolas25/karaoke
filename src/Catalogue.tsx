import { useEffect, useState } from "react";
import { FindVideo } from "./FindVideo";
import type { Wanted } from "./lyrics";
import type { Song } from "./songs";
import { normalize } from "./text";

/** Passages dans chaque liste : [depuis toujours, depuis 2 ans]. */
type Entry = Wanted & { classic: [number, number]; same: [number, number] };
type Data = { updated: string; songs: Entry[] };
type Props = {
  songs: Song[];
  onPick: (videoId: string, song: Wanted) => void;
  onDraw: (pool: Wanted[]) => void;
  onBack: () => void;
};

const PAGE = 50;
const LISTS = { classic: "Classique", same: "Même chanson" } as const;
const PERIODS = ["Depuis toujours", "Depuis 2 ans"];

/** Chansons de l'émission, les plus jouées d'abord. */
export function Catalogue({ songs, onPick, onDraw, onBack }: Props) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [list, setList] = useState<keyof typeof LISTS>("classic");
  const [period, setPeriod] = useState(1);
  const [shown, setShown] = useState(PAGE);
  const [picked, setPicked] = useState<Entry>();

  useEffect(() => {
    fetch("catalogue.json")
      .then((r) => r.json())
      .then(setData)
      .catch(() => setError("La liste ne se charge pas. Vérifiez votre connexion."));
  }, []);

  const owned = (e: Entry) => songs.find((s) => s.title === e.title && s.artist === e.artist);
  const pick = (e: Entry) => {
    const song = owned(e);
    if (song) onPick(song.videoId, e);
    else if (e.video) onPick(e.video, e);
    else setPicked(e);
  };

  if (picked)
    return <FindVideo auto song={picked} onFound={(id) => onPick(id, picked)} onBack={() => setPicked(undefined)} />;

  const found = (data?.songs ?? [])
    .filter((e) => e[list][period] > 0 && normalize(e.title + e.artist).includes(normalize(query)))
    .sort((a, b) => b[list][period] - a[list][period] || b[list][0] - a[list][0]);

  // Au hasard : seulement les chansons jouables tout de suite.
  const ready = found.flatMap((e) => {
    const song = owned(e);
    return song ? [{ ...e, video: song.videoId }] : e.video && !e.unsynced ? [e] : [];
  });

  return (
    <main className="home">
      <nav>
        <button className="quiet" onClick={onBack}>
          ← Retour
        </button>
      </nav>
      <h2>Chansons de l'émission</h2>
      <div className="tabs">
        {(Object.keys(LISTS) as (keyof typeof LISTS)[]).map((l) => (
          <button
            key={l}
            aria-pressed={l === list}
            onClick={() => {
              setList(l);
              setShown(PAGE);
            }}
          >
            {LISTS[l]}
          </button>
        ))}
      </div>
      <input
        type="search"
        aria-label="Titre ou artiste"
        placeholder="Titre ou artiste"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setShown(PAGE);
        }}
      />
      <div className="moments">
        {[1, 0].map((p) => (
          <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>
            {PERIODS[p]}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      <button className="main" disabled={!ready.length} onClick={() => onDraw(ready)}>
        Tirer une chanson au hasard
      </button>
      {data && (
        <p>
          {found.length} chansons, dont {found.filter((e) => e.video).length} prêtes à jouer. Pour les autres, en
          pointillés, il reste à choisir la vidéo. À droite, le nombre de passages dans cette liste.
        </p>
      )}
      <ul className="songs">
        {found.slice(0, shown).map((e) => (
          <li key={`${e.title}|${e.artist}`}>
            <button className={`card ${owned(e) ? "owned" : e.video ? "" : "todo"}`} onClick={() => pick(e)}>
              <strong>{e.title}</strong>
              <span>{e.artist}</span>
              <b aria-label={`${e[list][period]} passages`}>{e[list][period]}</b>
            </button>
          </li>
        ))}
      </ul>
      {found.length > shown && <button onClick={() => setShown(shown + PAGE)}>Afficher plus</button>}
      {data && (
        <small>
          Données du <a href="https://n-oubliez-pas-les-paroles.fandom.com/fr/">wiki Fandom NOPLP</a> (
          <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.fr">CC BY-SA</a>), via{" "}
          <a href="https://github.com/MickaelFontes/noplp-stats">noplp-stats</a>, passages comptés jusqu'au{" "}
          {new Date(`${data.updated}T12:00`).toLocaleDateString("fr-FR")}.
        </small>
      )}
    </main>
  );
}
