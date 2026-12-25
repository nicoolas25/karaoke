import { useEffect, useState } from "react";
import { draw } from "./draw";
import { FindVideo } from "./FindVideo";
import { Game } from "./Game";
import { Catalogue } from "./Catalogue";
import type { Wanted } from "./lyrics";
import { Setup } from "./Setup";
import { loadSongs, saveSongs, type Song } from "./songs";
import { useNav, type Step } from "./nav";
import { withShowLyrics } from "./wiki";
import { useYouTube, videoId } from "./youtube";

export function App() {
  const [songs, setSongs] = useState(loadSongs);
  const { page, go, replace, back, backWith } = useNav();
  // Chansons parmi lesquelles on tire au hasard.
  const [pool, setPool] = useState<Wanted[] | null>(null);
  // La liste reste en place derrière les autres écrans : on la retrouve telle quelle.
  const [listed, setListed] = useState(false);
  if (page.view === "list" && !listed) setListed(true);

  const open = (id: string, wanted?: Wanted) => go({ view: "song", id, wanted, origin: page.depth });
  const drawSong = (from: Wanted[]) => {
    const song = draw(from, (s) => `${s.title}|${s.artist}`);
    setPool(from);
    go({
      view: "song",
      id: song.video!,
      wanted: song,
      drawn: true,
      origin: page.view === "song" ? page.origin : page.depth,
    });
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

  const list = listed && (
    <div hidden={page.view !== "list"}>
      <Catalogue
        songs={songs}
        onPick={open}
        onFind={(song) => go({ view: "find", song })}
        onDraw={drawSong}
        onBack={back}
      />
    </div>
  );

  return (
    <>
      {list}
      {page.view === "home" && (
        <Home
          songs={songs}
          onList={() => go({ view: "list" })}
          onOpen={open}
          onRemove={(s) => update(songs.filter((x) => x !== s))}
        />
      )}
      {page.view === "find" && (
        <FindVideo
          auto={!page.from}
          song={page.song}
          onBack={back}
          onFound={(id) => {
            if (page.from) backWith(page.from, id);
            else replace({ view: "song", id, wanted: page.song, origin: page.depth - 1 });
          }}
        />
      )}
      {page.view === "song" && (
        <SongScreen
          key={page.id}
          id={page.id}
          wanted={page.wanted}
          song={songs.find((s) => s.videoId === page.id)}
          step={page.step}
          // Depuis le jeu, « Caler » prend sa place : on revient ensuite aux réglages.
          onStep={(step) => (page.step ? replace : go)({ ...page, step })}
          onSave={save}
          onReplace={(song) => go({ view: "find", song, from: page })}
          onRedraw={page.drawn && pool ? () => drawSong(pool) : undefined}
          onBack={back}
        />
      )}
    </>
  );
}

type HomeProps = {
  songs: Song[];
  onList: () => void;
  onOpen: (id: string) => void;
  onRemove: (s: Song) => void;
};

function Home({ songs, onList, onOpen, onRemove }: HomeProps) {
  return (
    <main className="home">
      <h1>À vous de chanter</h1>
      <p>La musique s'arrête, les paroles aussi. À vous de trouver la suite.</p>
      <button className="main" onClick={onList}>
        Chansons de l'émission
      </button>
      <AddSong onAdd={onOpen} />
      {songs.length > 0 && (
        <>
          <div className="row">
            <h2>Mes chansons</h2>
            <button onClick={() => onOpen(songs[Math.floor(Math.random() * songs.length)].videoId)}>Au hasard</button>
          </div>
          <ul className="songs">
            {songs.map((s) => (
              <li key={s.videoId}>
                <button className="card" onClick={() => onOpen(s.videoId)}>
                  <strong>{s.title}</strong>
                  <span>{s.artist}</span>
                  {s.best > 0 && <b aria-label={`Record : ${s.best} points`}>{s.best}</b>}
                </button>
                <button className="quiet" aria-label={`Retirer ${s.title}`} onClick={() => onRemove(s)}>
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
  step?: Step;
  onStep: (step: Step) => void;
  onSave: (s: Song) => void;
  onReplace: (song: Wanted) => void;
  onRedraw?: () => void;
  onBack: () => void;
};

function SongScreen({ id, wanted, song, step, onStep, onSave, onReplace, onRedraw, onBack }: ScreenProps) {
  const yt = useYouTube(id);
  const editing = !song || step === "edit";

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
          <button className="quiet" onClick={() => onStep("edit")}>
            Caler
          </button>
        )}
        <button className="quiet" onClick={() => onReplace(song ?? wanted ?? { title: "", artist: "" })}>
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
        <Game song={song} yt={yt} step={step} onStep={onStep} onSave={onSave} onBack={onBack} />
      ) : (
        <Setup
          id={id}
          wanted={wanted}
          song={song}
          yt={yt}
          onSave={(s) => {
            yt.player.current?.pauseVideo();
            onSave(s);
            if (step) onBack();
          }}
        />
      )}
    </main>
  );
}
