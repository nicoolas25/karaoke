import { useEffect, useState } from "react";
import { BackupPage } from "./BackupPage";
import { REMIND, unsaved, type Saved } from "./backup";
import { useDemo } from "./demo";
import { draw } from "./draw";
import { loadEntries, type Entry } from "./entries";
import { FindVideo } from "./FindVideo";
import { Game } from "./Game";
import { Catalogue } from "./Catalogue";
import { addPlay, counted, loadPlays, record, savePlays, withRecords, type Aim, type Play } from "./history";
import type { Wanted } from "./lyrics";
import { fromSite, withLines } from "./restore";
import { plan, type Item } from "./review";
import { ReviewPage } from "./ReviewPage";
import { StatsPage } from "./StatsPage";
import { MatchPage } from "./MatchPage";
import { MatchSong } from "./MatchSong";
import { loadMatch, loadResults, saveMatch, saveResults, swapSong, type Match, type Result } from "./match";
import { DemoSwitch } from "./DemoSwitch";
import { MorePage } from "./MorePage";
import { tabOf, Tabs, type Tab } from "./Tabs";
import { loadRules, saveRules, type Rules } from "./rules";
import { RulesPage } from "./RulesPage";
import { KeyPage } from "./KeyPage";
import { Setup } from "./Setup";
import { loadLast, saveLast } from "./last";
import { SongMenu } from "./SongMenu";
import { Synced } from "./Synced";
import { syncOf, keyOf, loadSongs, saveSongs, type Song } from "./songs";
import { useNav } from "./nav";
import { useTv, type Tv } from "./tv";
import { TvButtons } from "./TvControls";
import { DisplayPage } from "./DisplayPage";
import { aimText, FILTERS, SETTINGS, type Settings, type Step } from "./url";
import { withShowLyrics } from "./wiki";
import { useYouTube, videoId } from "./youtube";

export function App() {
  const [songs, setSongs] = useState(loadSongs);
  const [rules, setRules] = useState(loadRules);
  const changeRules = (next: Rules) => {
    setRules(next);
    saveRules(next);
  };
  const [plays, setPlays] = useState(loadPlays);
  const [demo, setDemo] = useDemo();
  const [match, setMatch] = useState(loadMatch);
  const changeMatch = (next: Match | null) => {
    setMatch(next);
    saveMatch(next);
  };
  const [results, setResults] = useState(loadResults);
  const changeResults = (next: Result[]) => {
    setResults(next);
    saveResults(next);
  };
  const [entries, setEntries] = useState<Entry[]>([]);
  useEffect(() => {
    loadEntries()
      .then((d) => setEntries(d.songs))
      .catch(() => {});
  }, []);
  /** Change à chaque chanson d'un match. */
  const [round, setRound] = useState(0);
  const tv = useTv();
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
    go({ view: "song", id, wanted, origin: page.depth, settings: loadLast() });
  const drawSong = (from: Wanted[]) => {
    const song = draw(from, (s) => `${s.title}|${s.artist}`);
    setPool(from);
    go({
      view: "song",
      id: song.video!,
      wanted: song,
      drawn: true,
      settings: page.view === "song" ? page.settings : loadLast(),
      origin: page.view === "song" ? page.origin : page.depth,
    });
  };
  const update = (next: Song[]) => {
    setSongs(next);
    saveSongs(next);
  };
  const changePlays = (next: Play[]) => {
    const scored = withRecords(songs, plays, next);
    if (scored.some((s, i) => s !== songs[i])) update(scored);
    setPlays(next);
    savePlays(next);
  };
  const notePlay = (play: Play) => {
    // Demande au navigateur de ne pas effacer nos données de lui-même ; il peut refuser.
    navigator.storage?.persist?.().catch(() => {});
    changePlays(addPlay(plays, play, demo));
  };
  // Une chanson dont on change la vidéo remplace l'ancienne et garde son record.
  const save = (song: Song) => {
    const same = (s: Song) => s.videoId === song.videoId || (s.title === song.title && s.artist === song.artist);
    const best = Math.max(song.best, record(plays, keyOf(song)), ...songs.filter(same).map((s) => s.best));
    update([{ ...song, best }, ...songs.filter((s) => !same(s))]);
  };

  const restore = (next: Saved) => {
    update(next.songs);
    setPlays(next.plays);
    savePlays(next.plays);
    changeRules(next.rules);
    changeResults(next.matches);
    tv.setDisplay(next.display);
  };

  const today = plan(counted(plays), entries, { count: rules.reviewCount, fresh: rules.reviewNew }, Date.now());
  const openItem = ({ song, video, aim }: Item, move = go) => {
    const cut = song.lastIndexOf("|");
    const wanted = { title: song.slice(0, cut), artist: song.slice(cut + 1) };
    const id = songs.find((s) => keyOf(s) === song)?.videoId ?? entries.find((e) => keyOf(e) === song)?.video ?? video;
    const origin = page.view === "song" ? page.origin : page.depth;
    move({
      view: "song",
      id,
      wanted,
      aim,
      origin,
      step: "play",
      settings: { ...SETTINGS, size: aim.size, short: true },
    });
  };
  const nextItem = page.view === "song" && page.aim ? today.due.find((i) => i.aim.hash !== page.aim?.hash) : undefined;

  const onTab = (tab: Tab) => {
    if (tab === page.view && !(page.view === "match" && page.cell !== undefined)) return scrollTo(0, 0);
    go(tab === "list" ? { view: "list", filters: filters ?? FILTERS } : { view: tab });
  };
  const tab = tabOf(page);

  const board = (
    <MatchPage
      match={match}
      results={results}
      entries={entries}
      songs={songs}
      onMatch={changeMatch}
      onResults={changeResults}
      open={page.view === "match" ? page.cell : undefined}
      onOpen={(cell) => go({ view: "match", cell })}
      onBack={back}
      onSing={(next) => {
        changeMatch(next);
        setRound(round + 1);
        // La chanson prend la place du thème choisi : on revient ensuite au tableau.
        (page.view === "match" && page.cell !== undefined ? replace : go)({ view: "match", singing: true });
      }}
    />
  );

  const list = filters && (
    <div hidden={page.view !== "list"}>
      <Catalogue
        songs={songs}
        filters={filters}
        onFilter={(filters) => tweak({ view: "list", filters })}
        onPick={open}
        onFind={(song) => go({ view: "find", song })}
        onDraw={drawSong}
      />
    </div>
  );

  return (
    <>
      {tab && <Tabs current={tab} onTab={onTab} demo={demo} onDemo={setDemo} />}
      {list}
      {page.view === "home" && (
        <Home
          songs={songs}
          entries={entries}
          due={today.due.length + today.fresh.length}
          unsaved={unsaved([...plays, ...results])}
          running={!!match}
          demo={demo}
          onDemo={setDemo}
          onGo={(view) => go({ view })}
          onList={() => go({ view: "list", filters: filters ?? FILTERS })}
          onOpen={open}
          onSongs={update}
        />
      )}
      {page.view === "find" && (
        <FindVideo
          auto={!page.from}
          song={page.song}
          onBack={back}
          onFound={(id) => {
            if (page.from) backWith(page.from, id);
            else replace({ view: "song", id, wanted: page.song, origin: page.depth - 1, settings: loadLast() });
          }}
        />
      )}
      {page.view === "rules" && (
        <RulesPage
          // Absent d'un historique d'avant le 25/12/2026.
          topic={page.topic ?? "coupure"}
          rules={rules}
          onRules={changeRules}
          songs={songs}
          id={page.id}
          onBack={back}
        />
      )}
      {page.view === "review" && (
        <ReviewPage
          today={today}
          rules={rules}
          onItem={openItem}
          onSong={(s) => open(songs.find((o) => keyOf(o) === keyOf(s))?.videoId ?? s.video!, s)}
          onRules={() => go({ view: "rules", topic: "revision" })}
          onBack={back}
        />
      )}
      {page.view === "stats" && (
        <StatsPage
          plays={plays}
          onPlays={changePlays}
          demo={demo}
          onDemo={setDemo}
          entries={entries}
          onFilter={(change) => {
            const filters = { ...FILTERS, ...change };
            go({ view: "list", filters });
          }}
          onSize={(size) => {
            const song = songs[Math.floor(Math.random() * songs.length)];
            const settings = { ...SETTINGS, size };
            if (song)
              go({
                view: "song",
                id: song.videoId,
                wanted: song && { title: song.title, artist: song.artist },
                origin: page.depth,
                settings,
              });
          }}
        />
      )}
      {page.view === "backup" && (
        <BackupPage
          saved={{ songs, plays, rules, matches: results, display: tv.display }}
          onRestore={restore}
          onBack={back}
        />
      )}
      {page.view === "display" && <DisplayPage tv={tv} onBack={back} />}
      {page.view === "more" && (
        <MorePage
          rules={rules}
          display={tv.display}
          unsaved={unsaved([...plays, ...results])}
          demo={demo}
          onDemo={setDemo}
          onGo={go}
        />
      )}
      {page.view === "key" && <KeyPage onBack={back} />}
      {page.view === "match" &&
        (page.singing && match && entries.length > 0 ? (
          <MatchSong
            // Une chanson remplacée ou lancée repart de zéro ; un résultat noté, non.
            key={round}
            match={match}
            entries={entries}
            songs={songs}
            rules={rules}
            tv={tv}
            demo={demo}
            onPlay={notePlay}
            onForget={(date) => changePlays(plays.filter((p) => p.date !== date))}
            onSave={save}
            onMatch={changeMatch}
            onSwap={(song) => {
              changeMatch(swapSong(match, entries, song));
              setRound(round + 1);
            }}
            onBack={back}
            board={board}
          />
        ) : (
          board
        ))}
      {page.view === "song" && (
        <SongScreen
          key={page.id + (page.aim ? aimText(page.aim) : "")}
          id={page.id}
          wanted={page.wanted}
          song={songs.find((s) => s.videoId === page.id)}
          entry={entries.find((e) => e.video === page.id)}
          step={page.step}
          settings={page.settings}
          rules={rules}
          onRules={() => go({ view: "rules", topic: "coupure", id: page.id })}
          onSettings={(settings) => {
            tweak({ ...page, settings });
            // Une révision impose ses propres choix : ils ne valent que pour elle.
            if (!page.aim) saveLast(settings);
          }}
          // Depuis le jeu, « Caler » prend sa place : on revient ensuite aux réglages.
          onStep={(step) => (page.step ? replace : go)({ ...page, step })}
          onSave={save}
          aim={page.aim}
          tv={tv}
          demo={demo}
          onNext={nextItem && (() => openItem(nextItem, replace))}
          onPlay={(play) => {
            const song = songs.find((s) => s.videoId === page.id);
            if (song) notePlay({ ...play, song: keyOf(song), video: page.id });
          }}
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
  entries: Entry[];
  onList: () => void;
  onGo: (view: "review" | "backup" | "match") => void;
  /** Chansons à réviser aujourd'hui, et parties jouées depuis le dernier export. */
  due: number;
  unsaved: number;
  /** Un match est en cours. */
  running: boolean;
  demo: boolean;
  onDemo: (on: boolean) => void;
  onOpen: (id: string, song?: Wanted) => void;
  onSongs: (songs: Song[]) => void;
};

function Home({ songs, entries, due, unsaved, running, demo, onDemo, onList, onGo, onOpen, onSongs }: HomeProps) {
  const [removed, setRemoved] = useState<{ song: Song; at: number }>();
  const openSong = (s: Song) => onOpen(s.videoId, { title: s.title, artist: s.artist });
  return (
    <main className="home">
      <h1>À vous de chanter</h1>
      <p>La musique s'arrête, les paroles aussi. À vous de trouver la suite.</p>
      <button className="main" onClick={onList}>
        Chansons de l'émission
      </button>
      <button onClick={() => onGo("review")}>Révision du jour{due > 0 && ` (${due})`}</button>
      <button onClick={() => onGo("match")}>{running ? "Reprendre le match" : "Match à plusieurs"}</button>
      <DemoSwitch demo={demo} onDemo={onDemo} />
      {unsaved >= REMIND && (
        <p className="warning">
          <strong>{unsaved} parties ne sont pas sauvegardées.</strong> Elles ne sont que dans ce navigateur, qui peut
          les effacer. <button onClick={() => onGo("backup")}>Les exporter</button>
        </p>
      )}
      <AddSong onAdd={onOpen} />
      {removed && (
        <p className="warning undo" role="status">
          <span>« {removed.song.title} » est retirée, avec son calage.</span>
          <button
            onClick={() => {
              onSongs([...songs.slice(0, removed.at), removed.song, ...songs.slice(removed.at)]);
              setRemoved(undefined);
            }}
          >
            Annuler
          </button>
        </p>
      )}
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
                  <Synced
                    sync={syncOf(
                      entries.find((e) => keyOf(e) === keyOf(s)),
                      s,
                    )}
                  />
                  {s.best > 0 && <b aria-label={`Record : ${s.best} points`}>{s.best}</b>}
                </button>
                <button className="quiet" aria-label={`Retirer ${s.title}`} onClick={() => {
                    setRemoved({ song: s, at: songs.indexOf(s) });
                    onSongs(songs.filter((x) => x !== s));
                  }}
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
  entry?: Entry;
  step?: Step;
  settings: Settings;
  rules: Rules;
  onRules: () => void;
  onSettings: (settings: Settings) => void;
  onStep: (step: Step) => void;
  onSave: (s: Song) => void;
  onPlay: (play: Omit<Play, "song" | "video">) => void;
  aim?: Aim;
  tv: Tv;
  demo: boolean;
  onNext?: () => void;
  onReplace: (song: Wanted) => void;
  onRedraw?: () => void;
  onBack: () => void;
};

function SongScreen({
  id,
  wanted,
  song,
  entry,
  step,
  settings,
  rules,
  onRules,
  onSettings,
  onStep,
  onSave,
  onPlay,
  aim,
  tv,
  demo,
  onNext,
  onReplace,
  onRedraw,
  onBack,
}: ScreenProps) {
  const yt = useYouTube(id);
  const editing = !song || step === "edit";
  const otherVideo = () => onReplace(song ?? wanted ?? { title: "", artist: "" });

  // Paroles à retélécharger, ou calage déjà fait par le site. Si on ne les retrouve pas, il reste à caler.
  const [lost, setLost] = useState(false);
  const loading = !lost && (song ? !song.lines.length : !!wanted?.title);
  useEffect(() => {
    if (!loading) return;
    let alive = true;
    (song ? withLines(song) : fromSite(id, wanted!))
      .then((s) => alive && (s ? onSave(s) : setLost(true)))
      .catch(() => alive && setLost(true));
    return () => {
      alive = false;
    };
  }, [loading]);

  // Après chaque calage, on cherche le texte de l'émission. En cas de panne, on réessaiera à la prochaine ouverture.
  const pending =
    song && song.lines.length > 0 && (!song.asked || song.lines.some((l) => l.lrc && !l.versions)) ? song : null;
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
        {song && !editing ? (
          <SongMenu
            song={song}
            sync={syncOf(entry, song)}
            playing={!!step}
            onSync={() => onStep("edit")}
            onVideo={otherVideo}
            onSave={onSave}
          />
        ) : (
          <button className="quiet" onClick={otherVideo}>
            Changer de vidéo
          </button>
        )}
        <TvButtons tv={tv} />
        {demo && <span className="demo">Démo : ne compte pas</span>}
      </nav>
      <div className="player" ref={yt.host} />
      {onRedraw && (
        <button className="quiet" onClick={onRedraw}>
          Tirer une autre chanson
        </button>
      )}
      {yt.error && <p className="error">{yt.error}</p>}
      {loading ? (
        <p role="status">Chargement des paroles…</p>
      ) : song && !editing && song.lines.length ? (
        <Game
          song={song}
          sync={syncOf(entry, song)}
          yt={yt}
          step={step}
          settings={settings}
          rules={rules}
          onRules={onRules}
          onSettings={onSettings}
          onStep={onStep}
          onSave={onSave}
          onPlay={onPlay}
          aim={aim}
          tv={tv.on}
          onNext={onNext}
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
            if (step === "edit") onBack();
          }}
        />
      )}
    </main>
  );
}
