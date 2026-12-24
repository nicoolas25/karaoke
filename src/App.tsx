import { useState } from "react";
import { Game } from "./Game";
import { Setup } from "./Setup";
import { loadSongs, saveSongs, type Song } from "./songs";
import { useYouTube, videoId } from "./youtube";

export function App() {
  const [songs, setSongs] = useState(loadSongs);
  const [current, setCurrent] = useState<string | null>(null);

  const update = (next: Song[]) => {
    setSongs(next);
    saveSongs(next);
  };
  const save = (song: Song) => update([song, ...songs.filter((s) => s.videoId !== song.videoId)]);

  if (current)
    return (
      <SongScreen
        key={current}
        id={current}
        song={songs.find((s) => s.videoId === current)}
        onSave={save}
        onBack={() => setCurrent(null)}
      />
    );

  return (
    <main className="home">
      <h1>À vous de chanter</h1>
      <p>La musique s'arrête, les paroles aussi. À vous de trouver la suite.</p>
      <AddSong onAdd={setCurrent} />
      {songs.length > 0 && (
        <>
          <div className="row">
            <h2>Mes chansons</h2>
            <button onClick={() => setCurrent(songs[Math.floor(Math.random() * songs.length)].videoId)}>
              Au hasard
            </button>
          </div>
          <ul className="songs">
            {songs.map((s) => (
              <li key={s.videoId}>
                <button className="card" onClick={() => setCurrent(s.videoId)}>
                  <strong>{s.title}</strong>
                  <span>{s.artist}</span>
                  {s.best > 0 && <b aria-label={`Record : ${s.best} points`}>{s.best}</b>}
                </button>
                <button
                  className="quiet"
                  aria-label={`Retirer ${s.title}`}
                  onClick={() => update(songs.filter((x) => x !== s))}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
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
      <label htmlFor="url">Ajouter une chanson</label>
      <div className="row">
        <input id="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Lien YouTube" required />
        <button className="main">Ajouter</button>
      </div>
      {error && <p className="error">{error}</p>}
      <a href="https://www.youtube.com/" target="_blank" rel="noopener">
        Chercher sur YouTube
      </a>
    </form>
  );
}

type ScreenProps = { id: string; song?: Song; onSave: (s: Song) => void; onBack: () => void };

function SongScreen({ id, song, onSave, onBack }: ScreenProps) {
  const yt = useYouTube(id);
  const [editing, setEditing] = useState(!song);
  return (
    <main className="stage">
      <nav className="row">
        <button className="quiet" onClick={onBack}>
          ← Mes chansons
        </button>
        {song && !editing && (
          <button className="quiet" onClick={() => setEditing(true)}>
            Caler les paroles
          </button>
        )}
      </nav>
      <div className="player" ref={yt.host} />
      {yt.error && <p className="error">{yt.error}</p>}
      {song && !editing ? (
        <Game song={song} yt={yt} onScore={(best) => onSave({ ...song, best })} />
      ) : (
        <Setup
          id={id}
          song={song}
          yt={yt}
          onSave={(s) => {
            yt.player.current?.pauseVideo();
            onSave(s);
            setEditing(false);
          }}
        />
      )}
    </main>
  );
}
