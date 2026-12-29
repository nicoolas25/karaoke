import { useEffect, useState } from "react";
import { BackupPage } from "./BackupPage";
import { REMIND, unsaved, type Saved } from "./backup";
import { useDemo } from "./demo";
import { draw } from "./draw";
import { loadEntries, ready, type Entry } from "./entries";
import { WithFill, type Fill } from "./FillOption";
import { FindVideo } from "./FindVideo";
import { Game } from "./Game";
import { Catalogue } from "./Catalogue";
import { refresh } from "./aim";
import {
  addPlay,
  counted,
  loadPlays,
  loadScored,
  record,
  savePlays,
  withRecords,
  type Aim,
  type Play,
} from "./history";
import type { Wanted } from "./lyrics";
import { fromSite, mend, withLines } from "./restore";
import { plan, type Item } from "./review";
import { ReviewPage } from "./ReviewPage";
import { StatsPage } from "./StatsPage";
import { MatchPage } from "./MatchPage";
import { MatchSong } from "./MatchSong";
import { loadMatch, loadResults, saveMatch, saveResults, swapSong, type Match, type Result } from "./match";
import { MorePage } from "./MorePage";
import { tabOf, Tabs, type Tab } from "./Tabs";
import { loadRules, saveRules, type Rules } from "./rules";
import { RulesPage } from "./RulesPage";
import { KeyPage } from "./KeyPage";
import { Setup } from "./Setup";
import { loadLast, saveLast } from "./last";
import { SongMenu } from "./SongMenu";
import { syncOf, keyOf, saveSongs, type Song } from "./songs";
import { useNav } from "./nav";
import { useTv, type Tv } from "./tv";
import { TvButtons } from "./TvControls";
import { DisplayPage } from "./DisplayPage";
import { BackIcon, DrawIcon, MatchIcon, ReviewIcon, SaveIcon, VideoIcon } from "./icons";
import { aimText, FILTERS, SETTINGS, type Settings, type Step } from "./url";
import { withShowLyrics } from "./wiki";
import { VideoTrouble } from "./VideoTrouble";
import { useYouTube } from "./youtube";

export function App() {
  const [rules, setRules] = useState(loadRules);
  const changeRules = (next: Rules) => {
    setRules(next);
    saveRules(next);
  };
  const [plays, setPlays] = useState(loadPlays);
  const [songs, setSongs] = useState(() => loadScored(plays));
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
    const lines = songs.find((s) => keyOf(s) === play.song)?.lines ?? [];
    changePlays(addPlay(lines.length ? refresh(plays, play.song, lines) : plays, play, demo));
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

  const board = (fill: Fill) => (
    <MatchPage
      fill={fill}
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

  // Au hasard depuis l'accueil : les chansons des deux dernières années.
  const pickable =
    page.view === "home"
      ? ready(
          entries.filter((e) => e.classic[1] > 0),
          songs,
        )
      : [];

  const list = filters && (
    <div hidden={page.view !== "list"}>
      <Catalogue
        songs={songs}
        onSongs={update}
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
          due={today.due.length}
          unsaved={unsaved([...plays, ...results])}
          running={!!match}
          onGo={(view) => go({ view })}
          onDraw={pickable.length ? () => drawSong(pickable) : undefined}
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
      {page.view === "match" && (
        <WithFill>
          {(fill) =>
            page.singing && match && entries.length > 0 ? (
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
                board={board(fill)}
                ear={fill.active}
                voice={fill.ear}
              />
            ) : (
              board(fill)
            )
          }
        </WithFill>
      )}
      {page.view === "song" && (
        <SongScreen
          key={page.id + (page.aim ? aimText(page.aim) : "")}
          id={page.id}
          wanted={page.wanted}
          song={songs.find((s) => s.videoId === page.id)}
          entry={entries.find((e) => e.video === page.id)}
          step={page.step}
          // Une page gardée par le navigateur peut dater d'avant le choix de l'épreuve.
          settings={{ ...SETTINGS, ...page.settings }}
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
  /** Passages à réviser aujourd'hui, et parties jouées depuis le dernier export. */
  due: number;
  unsaved: number;
  /** Un match est en cours. */
  running: boolean;
  onGo: (view: "review" | "backup" | "match") => void;
  /** Absent tant que la liste des chansons n'est pas chargée. */
  onDraw?: () => void;
};

/** De quoi jouer tout de suite ; le reste est dans les onglets. */
const Home = ({ due, unsaved, running, onGo, onDraw }: HomeProps) => (
  <main className="home">
    <h1>À vous de chanter</h1>
    <p>La musique s'arrête, les paroles aussi. À vous de trouver la suite.</p>
    {running && (
      <button className="main" onClick={() => onGo("match")}>
        <MatchIcon /> Reprendre le match
      </button>
    )}
    <button className={due > 0 && !running ? "main" : ""} onClick={() => onGo("review")}>
      <ReviewIcon /> Révision du jour{due > 0 && ` (${due})`}
    </button>
    <button className={due || running ? "" : "main"} disabled={!onDraw} onClick={onDraw}>
      <DrawIcon /> Tirer une chanson au hasard
    </button>
    {unsaved >= REMIND && (
      <p className="warning">
        <strong>{unsaved} parties ne sont pas sauvegardées.</strong> Elles ne sont que dans ce navigateur, qui peut les
        effacer.{" "}
        <button onClick={() => onGo("backup")}>
          <SaveIcon /> Les exporter
        </button>
      </p>
    )}
  </main>
);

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

  // Minutage faux, venu du site de paroles : on prend une autre version, sauf en pleine partie.
  const [mended, setMended] = useState(false);
  const duration = entry?.duration ?? yt.info.duration;
  const checkable = !!song?.lines.length && !!duration && (!step || step === "edit");
  useEffect(() => {
    if (!checkable) return;
    let alive = true;
    mend(song!, duration)
      .then((s) => {
        if (!alive || !s) return;
        onSave(s);
        setMended(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [checkable, duration]);

  // Après chaque calage, on cherche le texte de l'émission. En cas de panne, on réessaiera à la prochaine ouverture.
  const pending =
    song &&
    song.lines.length > 0 &&
    (!song.asked || song.cut === undefined || song.lines.some((l) => l.lrc && !l.versions))
      ? song
      : null;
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
          <BackIcon /> Retour
        </button>
        {song && !editing ? (
          <SongMenu sync={syncOf(entry, song)} onSync={() => onStep("edit")} onVideo={otherVideo} />
        ) : (
          <button className="quiet" onClick={otherVideo}>
            <VideoIcon /> Changer de vidéo
          </button>
        )}
        {onRedraw && (
          <button className="quiet" onClick={onRedraw}>
            <DrawIcon /> Autre tirage
          </button>
        )}
        <TvButtons tv={tv} />
        {demo && <span className="demo">Démo : ne compte pas</span>}
      </nav>
      <div className="player" ref={yt.host} />
      <VideoTrouble yt={yt} />
      {mended && (
        <p role="status">
          Le minutage des paroles était faux : elles viennent d'être remplacées par une autre version.
        </p>
      )}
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
          key={song?.track}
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
