import { useState } from "react";
import type { Entry } from "./entries";
import { AddIcon, CloseIcon, DrawIcon, UndoIcon } from "./icons";
import type { Wanted } from "./lyrics";
import { keyOf, syncOf, type Song } from "./songs";
import { Synced } from "./Synced";
import { videoId } from "./youtube";

type Props = {
  songs: Song[];
  /** Celles que laissent la recherche et les filtres. */
  found: Song[];
  onSongs: (songs: Song[]) => void;
  entries: Entry[];
  onOpen: (id: string, song?: Wanted) => void;
  onDraw: (pool: Wanted[]) => void;
};

/** Chansons déjà ouvertes sur cet appareil, et ajout d'une vidéo. */
export function MySongs({ songs, found, onSongs, entries, onOpen, onDraw }: Props) {
  const [removed, setRemoved] = useState<{ song: Song; at: number }>();
  return (
    <>
      <details>
        <summary>Ajouter une vidéo YouTube</summary>
        <AddSong onAdd={onOpen} />
      </details>
      {removed && (
        <p className="warning undo" role="status">
          <span>« {removed.song.title} » est retirée, avec son calage.</span>
          <button
            onClick={() => {
              onSongs([...songs.slice(0, removed.at), removed.song, ...songs.slice(removed.at)]);
              setRemoved(undefined);
            }}
          >
            <UndoIcon /> Annuler
          </button>
        </p>
      )}
      {!songs.length && <p>Les chansons que vous ouvrez se rangent ici.</p>}
      {songs.length > 0 && !found.length && <p>Aucune chanson déjà ouverte ne correspond à ces choix.</p>}
      {found.length > 0 && (
        <button
          className="main"
          onClick={() => onDraw(found.map(({ title, artist, videoId }) => ({ title, artist, video: videoId })))}
        >
          <DrawIcon /> Tirer une chanson au hasard
        </button>
      )}
      <ul className="songs">
        {found.map((s) => (
          <li key={s.videoId}>
            <button className="card" onClick={() => onOpen(s.videoId, { title: s.title, artist: s.artist })}>
              <strong>{s.title}</strong>
              <span>{s.artist}</span>
              <Synced
                sync={syncOf(
                  entries.find((e) => keyOf(e) === keyOf(s)),
                  s,
                )}
              />
              {s.best > 0 && <b aria-label={`Record : ${s.best} points`}>{s.best}</b>}
            </button>
            <button
              className="quiet"
              aria-label={`Retirer ${s.title}`}
              onClick={() => {
                setRemoved({ song: s, at: songs.indexOf(s) });
                onSongs(songs.filter((x) => x !== s));
              }}
            >
              <CloseIcon />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function AddSong({ onAdd }: { onAdd: (id: string) => void }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="add"
      onSubmit={(e) => {
        e.preventDefault();
        const id = videoId(url);
        if (id) onAdd(id);
        else setError("Ce lien YouTube n'est pas reconnu.");
      }}
    >
      <label htmlFor="url">Lien de la vidéo</label>
      <div className="row">
        <input id="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Lien YouTube" required />
        <button className="main">
          <AddIcon /> Ajouter
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      <a href="https://www.youtube.com/" target="_blank" rel="noopener">
        Chercher sur YouTube
      </a>
    </form>
  );
}
