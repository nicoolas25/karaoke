import { useEffect, useState } from "react";
import { draw } from "./draw";
import { FindVideo } from "./FindVideo";
import { Game } from "./Game";
import { Catalogue } from "./Catalogue";
import type { Wanted } from "./lyrics";
import { loadRules, saveRules, type Rules } from "./rules";
import { RulesPage } from "./RulesPage";
import { Setup } from "./Setup";
import { loadSongs, saveSongs, type Song } from "./songs";
import { useNav } from "./nav";
import { FILTERS, SETTINGS, type Settings, type Step } from "./url";
import { withShowLyrics } from "./wiki";
import { useYouTube, videoId } from "./youtube";

export function App() {
  const [songs, setSongs] = useState(loadSongs);
  const [rules, setRules] = useState(loadRules);
  const changeRules = (next: Rules) => {
    setRules(next);
    saveRules(next);
  };
  const { page, go, replace, tweak, back, backWith } = useNav();
  // Chansons parmi lesquelles on tire au hasard.
  const [pool, setPool] = useState<Wanted[] | null>(null);
  // La liste reste en place derrière les autres écrans : on la retrouve telle quelle.
  const [filters, setFilters] = useState(page.view === "list" ? page.filters : null);
  if (page.view === "list" && page.filters !== filters) setFilters(page.filters);

  useEffect(() => {
    const song = page.view === "song" ? (songs.find((s) => s.videoId === page.id) ?? page.wanted) : undefined;
    document.title = song ? `${song.title} · À vous de chanter` : "À vous de chanter";
  }, [page, songs]);

  const open = (id: string, wanted?: Wanted) =>
    go({ view: "song", id, wanted, origin: page.depth, settings: SETTINGS });
  const drawSong = (from: Wanted[]) => {
    const song = draw(from, (s) => `${s.title}|${s.artist}`);
    setPool(from);
    go({
      view: "song",
      id: song.video!,
      wanted: song,
      drawn: true,
      settings: page.view === "song" ? page.settings : SETTINGS,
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

  const list = filters && (
    <div hidden={page.view !== "list"}>
      <Catalogue
        songs={songs}
        filters={filters}
        onFilter={(filters) => tweak({ view: "list", filters })}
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
          onRules={() => go({ view: "rules" })}
          onList={() => go({ view: "list", filters: filters ?? FILTERS })}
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
            else replace({ view: "song", id, wanted: page.song, origin: page.depth - 1, settings: SETTINGS });
          }}
        />
      )}
      {page.view === "rules" && (
        <RulesPage rules={rules} onRules={changeRules} songs={songs} id={page.id} onBack={back} />
      )}
      {page.view === "song" && (
        <SongScreen
          key={page.id}
          id={page.id}
          wanted={page.wanted}
          song={songs.find((s) => s.videoId === page.id)}
          step={page.step}
          settings={page.settings}
          rules={rules}
          onRules={() => go({ view: "rules", id: page.id })}
          onSettings={(settings) => tweak({ ...page, settings })}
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
  onRules: () => void;
  onOpen: (id: string, song?: Wanted) => void;
  onRemove: (s: Song) => void;
};

function Home({ songs, onList, onRules, onOpen, onRemove }: HomeProps) {
  const openSong = (s: Song) => onOpen(s.videoId, { title: s.title, artist: s.artist });
  return (
    <main className="home">
      <h1>À vous de chanter</h1>
      <p>La musique s'arrête, les paroles aussi. À vous de trouver la suite.</p>
      <button className="main" onClick={onList}>
        Chansons de l'émission
      </button>
      <button onClick={onRules}>Règles de coupure</button>
      <AddSong onAdd={onOpen} />
      {songs.length > 0 && (
        <>
          <div className="row">
            <h2>Mes chansons</h2>
            <button onClick={() => openSong(songs[Math.floor(Math.random() * songs.length)])}>Au hasard</button>
          </div>
          <ul className="songs">
            {songs.map((s) => (
              <li key={s.videoId}>
                <button className="card" onClick={() => openSong(s)}>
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
  settings: Settings;
  rules: Rules;
  onRules: () => void;
  onSettings: (settings: Settings) => void;
  onStep: (step: Step) => void;
  onSave: (s: Song) => void;
  onReplace: (song: Wanted) => void;
  onRedraw?: () => void;
  onBack: () => void;
};

function SongScreen({
  id,
  wanted,
  song,
  step,
  settings,
  rules,
  onRules,
  onSettings,
  onStep,
  onSave,
  onReplace,
  onRedraw,
  onBack,
}: ScreenProps) {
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
        <Game
          song={song}
          yt={yt}
          step={step}
          settings={settings}
          rules={rules}
          onRules={onRules}
          onSettings={onSettings}
          onStep={onStep}
          onSave={onSave}
          onBack={onBack}
        />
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
