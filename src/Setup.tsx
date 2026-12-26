import { useEffect, useMemo, useState } from "react";
import { parseLrc } from "./game";
import { OkIcon, SearchIcon } from "./icons";
import { byDuration, cleanTitle, findKnown, findLyrics, fits, searchLyrics, type Track, type Wanted } from "./lyrics";
import { Offset } from "./Offset";
import type { Song } from "./songs";
import type { useYouTube } from "./youtube";

type Props = { id: string; wanted?: Wanted; song?: Song; yt: ReturnType<typeof useYouTube>; onSave: (s: Song) => void };

/** Trouve les paroles puis les cale sur la vidéo. */
export function Setup({ id, wanted, song, yt, onSave }: Props) {
  const [query, setQuery] = useState(song ? `${song.artist} ${song.title}` : "");
  const [found, setFound] = useState<Track[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  /** On garde les paroles de la chanson tant qu'une autre version n'est pas choisie. */
  const [keep, setKeep] = useState(!!song?.lines.length);
  const [pasted, setPasted] = useState("");
  const [status, setStatus] = useState(song ? "" : "Recherche des paroles…");
  const [offset, setOffset] = useState(song?.offset ?? 0);
  const { title, author } = yt.info;
  const duration = wanted?.duration ?? yt.info.duration;

  const show = (tracks: Track[]) => {
    setFound(tracks);
    setPicked(null);
    setStatus(tracks.length || keep ? "" : "Pas de paroles synchronisées. Précisez l'artiste et le titre.");
  };
  const fail = () => setStatus("Le site de paroles ne répond pas. Réessayez dans un instant.");

  useEffect(() => {
    if (!(song || wanted || title)) return;
    let alive = true;
    (song || wanted ? findKnown({ ...(song ?? wanted)!, duration: duration || undefined }) : findLyrics(title, author))
      .then((r) => {
        if (!alive) return;
        setQuery(r.query);
        show(r.tracks);
      })
      .catch(() => alive && !keep && fail());
    return () => {
      alive = false;
    };
  }, [title]);

  const tracks = useMemo(() => byDuration(found, duration), [found, duration]);
  const track = tracks.find((t) => t.id === picked) ?? (keep ? undefined : tracks[0]);
  const pastedLines = parseLrc(pasted);
  const lines = pastedLines.length ? pastedLines : track ? parseLrc(track.syncedLyrics!) : (song?.lines ?? []);
  const sung = lines.filter((l) => l.text);
  const time = yt.time - offset;
  const save = () =>
    onSave({
      videoId: id,
      title: wanted?.title ?? track?.trackName ?? song?.title ?? (query || cleanTitle(title)),
      artist: wanted?.artist ?? track?.artistName ?? song?.artist ?? author,
      lines,
      offset,
      best: song?.best ?? 0,
      track: pastedLines.length ? undefined : (track?.id ?? song?.track),
      pasted: pastedLines.length > 0 || (!track && song?.pasted) || undefined,
      saved: aligned ? undefined : Date.now(),
    });

  // Paroles et vidéo de même durée : déjà calées, on passe directement au jeu.
  const aligned = useMemo(() => !song && !!wanted && fits(track, tracks, duration), [track, tracks]);
  useEffect(() => {
    if (aligned) save();
  }, [aligned]);

  // Fenêtre de lignes autour de l'instant courant.
  const at = Math.max(
    0,
    sung.findLastIndex((l) => l.t <= time),
  );
  const from = Math.max(0, at - 1);

  return (
    <section className="setup">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          setStatus("Recherche des paroles…");
          setKeep(false);
          searchLyrics(query).then(show).catch(fail);
        }}
      >
        <input
          aria-label="Artiste et titre"
          placeholder="Artiste et titre"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button>
          <SearchIcon /> Chercher
        </button>
      </form>
      {status && <p role="status">{status}</p>}
      {!title && !song && !wanted && yt.ready && !found.length && <p>Titre introuvable : saisissez-le ci-dessus.</p>}

      {tracks.length > (song?.lines.length ? 0 : 1) && !pastedLines.length && (
        <select
          aria-label="Version des paroles"
          value={track?.id ?? ""}
          onChange={(e) => {
            setPicked(Number(e.target.value) || null);
            setKeep(!e.target.value);
          }}
        >
          {!!song?.lines.length && <option value="">Paroles actuelles</option>}
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.artistName} – {t.trackName} ({clock(t.duration ?? 0)})
            </option>
          ))}
        </select>
      )}

      {sung.length > 0 && (
        <>
          <h2>Calez les paroles</h2>
          <p>
            Lancez la vidéo, puis touchez une ligne au moment où elle commence à être chantée. Affinez ensuite avec le
            curseur.
          </p>
          <ol className="sync">
            {sung.slice(from, from + 5).map((l, i) => (
              <li key={from + i}>
                <button
                  className={from + i === at && time >= l.t ? "now" : ""}
                  disabled={!yt.playing}
                  onClick={() => setOffset(yt.player.current!.getCurrentTime() - l.t)}
                >
                  {l.text}
                </button>
              </li>
            ))}
          </ol>
          <Offset offset={offset} onOffset={setOffset} />
          <button className="main" onClick={save}>
            <OkIcon /> C'est calé, jouer
          </button>
        </>
      )}

      <details>
        <summary>Coller des paroles au format LRC</summary>
        <textarea
          aria-label="Paroles LRC"
          rows={6}
          placeholder="[00:12.50]Première ligne"
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
        />
        {pasted && !pastedLines.length && (
          <p className="error">Chaque ligne doit commencer par son minutage, comme [00:12.50].</p>
        )}
      </details>
    </section>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
