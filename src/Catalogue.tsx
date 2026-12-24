import { useEffect, useState } from "react";
import type { Wanted } from "./lyrics";
import type { Song } from "./songs";
import { normalize } from "./text";
import { findVideo, saveYoutubeKey, videoId, youtubeKey } from "./youtube";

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
    else setPicked(e);
  };

  if (picked)
    return <FindVideo song={picked} onFound={(id) => onPick(id, picked)} onBack={() => setPicked(undefined)} />;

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
      {data && <p>{found.length} chansons. À droite, le nombre de passages dans l'émission.</p>}
      <ul className="songs">
        {found.slice(0, shown).map((e) => (
          <li key={`${e.title}|${e.artist}`}>
            <button className={owned(e) ? "card owned" : "card"} onClick={() => pick(e)}>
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

/** Avec une clé d'API, la vidéo est trouvée seule. Sinon : recherche YouTube, puis lien collé. */
function FindVideo({ song, onFound, onBack }: { song: Wanted; onFound: (id: string) => void; onBack: () => void }) {
  const [url, setUrl] = useState("");
  const [key, setKey] = useState("");
  const [status, setStatus] = useState("");
  const query = `${song.artist} ${song.title}`;

  const search = () => {
    setStatus("Recherche de la vidéo…");
    findVideo(query)
      .then((id) => (id ? onFound(id) : setStatus("Aucune vidéo trouvée. Collez un lien ci-dessous.")))
      .catch((e: Error) => setStatus(e.message));
  };
  useEffect(() => {
    if (youtubeKey()) search();
  }, []);

  const submit = (text: string) => {
    setUrl(text);
    const id = videoId(text);
    if (id) onFound(id);
    else setStatus("Ce lien YouTube n'est pas reconnu.");
  };

  return (
    <main className="home">
      <nav>
        <button className="quiet" onClick={onBack}>
          ← Retour
        </button>
      </nav>
      <div className="card">
        <strong>{song.title}</strong>
        <span>{song.artist}</span>
      </div>
      {status && <p role="status">{status}</p>}
      <p>Choisissez une vidéo sur YouTube, touchez Partager puis Copier le lien, et revenez ici.</p>
      <a
        className="button main"
        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`}
        target="_blank"
        rel="noopener"
      >
        Chercher sur YouTube
      </a>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          submit(url);
        }}
      >
        <input
          aria-label="Lien YouTube"
          placeholder="Lien YouTube"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button
          type="button"
          onClick={() =>
            navigator.clipboard
              .readText()
              .then(submit)
              .catch(() => setStatus("Collez le lien dans le champ, puis validez."))
          }
        >
          Coller
        </button>
      </form>
      <details>
        <summary>Trouver les vidéos automatiquement</summary>
        <p>
          Il faut une clé gratuite « YouTube Data API v3 », à créer dans la{" "}
          <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">
            console Google
          </a>
          . Limitez-la au site {location.origin}. Elle reste dans ce navigateur et permet 100 recherches par jour.
        </p>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            saveYoutubeKey(key);
            search();
          }}
        >
          <input
            aria-label="Clé YouTube"
            type="password"
            autoComplete="off"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            required
          />
          <button>Enregistrer</button>
        </form>
      </details>
    </main>
  );
}
