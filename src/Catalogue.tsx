import { useEffect, useState } from "react";
import { FindVideo } from "./FindVideo";
import type { Wanted } from "./lyrics";
import type { Song } from "./songs";
import { normalize } from "./text";

type Entry = Wanted & { total: number; recent: number };
type Data = { updated: string; songs: Entry[] };
type Props = { songs: Song[]; onPick: (videoId: string, song: Wanted) => void; onBack: () => void };

const PAGE = 50;
const SORTS = { recent: "Depuis 2 ans", total: "Depuis toujours" } as const;

/** Chansons de l'émission, les plus jouées d'abord. */
export function Catalogue({ songs, onPick, onBack }: Props) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("recent");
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
    .filter((e) => e[sort] > 0 && normalize(e.title + e.artist).includes(normalize(query)))
    .sort((a, b) => b[sort] - a[sort] || b.total - a.total);

  return (
    <main className="home">
      <nav>
        <button className="quiet" onClick={onBack}>
          ← Retour
        </button>
      </nav>
      <h2>Chansons de l'émission</h2>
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
        {(Object.keys(SORTS) as (keyof typeof SORTS)[]).map((s) => (
          <button key={s} aria-pressed={s === sort} onClick={() => setSort(s)}>
            {SORTS[s]}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      {data && (
        <p>
          {found.length} chansons, dont {found.filter((e) => e.video).length} prêtes à jouer. Pour les autres, en
          pointillés, il reste à choisir la vidéo. À droite, le nombre de passages dans l'émission.
        </p>
      )}
      <ul className="songs">
        {found.slice(0, shown).map((e) => (
          <li key={`${e.title}|${e.artist}`}>
            <button className={`card ${owned(e) ? "owned" : e.video ? "" : "todo"}`} onClick={() => pick(e)}>
              <strong>{e.title}</strong>
              <span>{e.artist}</span>
              <b aria-label={`${e[sort]} passages`}>{e[sort]}</b>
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
