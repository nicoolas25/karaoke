import { useEffect, useState } from "react";
import { draw } from "./draw";
import { FindVideo } from "./FindVideo";
import { Game } from "./Game";
import { Catalogue } from "./Catalogue";
import type { Wanted } from "./lyrics";
import { Setup } from "./Setup";
import { loadSongs, saveSongs, type Song } from "./songs";
import { withShowLyrics } from "./wiki";
import { useYouTube, videoId } from "./youtube";

export function App() {
  const [songs, setSongs] = useState(loadSongs);
  const [current, setCurrent] = useState<string | null>(null);

  const [browsing, setBrowsing] = useState(false);
  const [wanted, setWanted] = useState<Wanted>();
  const [replacing, setReplacing] = useState(false);

  // Chansons parmi lesquelles la chanson ouverte a été tirée au hasard.
  const [pool, setPool] = useState<Wanted[] | null>(null);

  const open = (id: string, song?: Wanted, from: Wanted[] | null = null) => {
    setPool(from);
    setWanted(song);
    setCurrent(id);
  };
  const drawSong = (from: Wanted[]) => {
    const song = draw(from, (s) => `${s.title}|${s.artist}`);
    open(song.video!, song, from);
  };
  const update = (next: Song[]) => {
    setSongs(next);
    saveSongs(next);
  };
  // Une chanson dont on change la vidéo remplace l'ancienne et garde son record.
  const save = (song: Song) => {
    const same = (s: Song) => s.videoId === song.videoId || (s.title === song.title && s.artist === song.artist);
    const best = Math.max(song.best, ...songs.filter(same).map((s) => s.best));
    update([{ ...song, best }, ...songs.filter((s) => !same(s))]);
  };

  if (current && replacing) {
    const song = songs.find((s) => s.videoId === current) ?? wanted ?? { title: "", artist: "" };
    return (
      <FindVideo
        song={song}
        onBack={() => setReplacing(false)}
        onFound={(id) => {
          setReplacing(false);
          if (id === current) return;
          open(id, song.title ? { title: song.title, artist: song.artist } : undefined, pool);
        }}
      />
    );
  }
  if (current)
    return (
      <SongScreen
        key={current}
        id={current}
        wanted={wanted}
        song={songs.find((s) => s.videoId === current)}
        onSave={save}
        onReplace={() => setReplacing(true)}
        onRedraw={pool ? () => drawSong(pool) : undefined}
        onBack={() => setCurrent(null)}
      />
    );

  if (browsing) return <Catalogue songs={songs} onPick={open} onDraw={drawSong} onBack={() => setBrowsing(false)} />;

  return (
    <main className="home">
      <h1>À vous de chanter</h1>
      <p>La musique s'arrête, les paroles aussi. À vous de trouver la suite.</p>
      <button className="main" onClick={() => setBrowsing(true)}>
        Chansons de l'émission
      </button>
      <AddSong onAdd={open} />
      {songs.length > 0 && (
        <>
          <div className="row">
            <h2>Mes chansons</h2>
            <button onClick={() => open(songs[Math.floor(Math.random() * songs.length)].videoId)}>Au hasard</button>
          </div>
          <ul className="songs">
            {songs.map((s) => (
              <li key={s.videoId}>
                <button className="card" onClick={() => open(s.videoId)}>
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

type ScreenProps = {
  id: string;
  wanted?: Wanted;
  song?: Song;
  onSave: (s: Song) => void;
  onReplace: () => void;
  onRedraw?: () => void;
  onBack: () => void;
};

function SongScreen({ id, wanted, song, onSave, onReplace, onRedraw, onBack }: ScreenProps) {
  const yt = useYouTube(id);
  const [editing, setEditing] = useState(!song);

  // Après chaque calage, on cherche le texte de l'émission. En cas de panne, on réessaiera à la prochaine ouverture.
  const pending = song && (!song.asked || song.lines.some((l) => l.lrc && !l.versions)) ? song : null;
  useEffect(() => {
    if (!pending) return;
    let alive = true;
    withShowLyrics(pending)
      .then((s) => alive && onSave(s))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [pending]);

  return (
    <main className="stage">
      <nav className="row">
        <button className="quiet" onClick={onBack}>
          ← Retour
        </button>
        {song && !editing && (
          <button className="quiet" onClick={() => setEditing(true)}>
            Caler
          </button>
        )}
        <button className="quiet" onClick={onReplace}>
          Autre vidéo
        </button>
      </nav>
      <div className="player" ref={yt.host} />
      {onRedraw && (
        <button className="quiet" onClick={onRedraw}>
          Tirer une autre chanson
        </button>
      )}
      {yt.error && <p className="error">{yt.error}</p>}
      {song && !editing ? (
        <Game song={song} yt={yt} onSave={onSave} />
      ) : (
        <Setup
          id={id}
          wanted={wanted}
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
