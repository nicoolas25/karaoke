import { useEffect, useState } from "react";
import { parseLrc } from "./game";
import { byDuration, cleanTitle, findKnown, findLyrics, searchLyrics, type Track, type Wanted } from "./lyrics";
import type { Song } from "./songs";
import type { useYouTube } from "./youtube";

type Props = { id: string; wanted?: Wanted; song?: Song; yt: ReturnType<typeof useYouTube>; onSave: (s: Song) => void };

const REACH = 2;
const FINE = 0.05;

/** Trouve les paroles puis les cale sur la vidéo. */
export function Setup({ id, wanted, song, yt, onSave }: Props) {
  const [query, setQuery] = useState(song ? `${song.artist} ${song.title}` : "");
  const [found, setFound] = useState<Track[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [pasted, setPasted] = useState("");
  const [status, setStatus] = useState(song ? "" : "Recherche des paroles…");
  const [offset, setOffset] = useState(song?.offset ?? 0);
  // Le slider couvre REACH secondes de part et d'autre du dernier calage au toucher.
  const [center, setCenter] = useState(offset);
  const moveTo = (value: number) => {
    setOffset(value);
    setCenter(value);
  };
  const nudge = (step: number) =>
    Math.abs(offset + step - center) > REACH ? moveTo(offset + step) : setOffset(offset + step);
  const { title, author } = yt.info;
  const duration = wanted?.duration ?? yt.info.duration;

  const show = (tracks: Track[]) => {
    setFound(tracks);
    setPicked(null);
    setStatus(tracks.length ? "" : "Pas de paroles synchronisées. Précisez l'artiste et le titre.");
  };
  const fail = () => setStatus("Le site de paroles ne répond pas. Réessayez dans un instant.");

  useEffect(() => {
    if (song?.lines.length || !(song || wanted || title)) return;
    let alive = true;
    (song || wanted ? findKnown((song ?? wanted)!) : findLyrics(title, author))
      .then((r) => {
        if (!alive) return;
        setQuery(r.query);
        show(r.tracks);
      })
      .catch(() => alive && fail());
    return () => {
      alive = false;
    };
  }, [title]);

  const tracks = byDuration(found, duration);
  const track = tracks.find((t) => t.id === picked) ?? tracks[0];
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
      plain: song?.plain,
      track: pastedLines.length ? undefined : (track?.id ?? song?.track),
      pasted: pastedLines.length > 0 || (!track && song?.pasted) || undefined,
      saved: aligned ? undefined : Date.now(),
    });

  // Paroles et vidéo de même durée : déjà calées, on passe directement au jeu.
  const aligned = !song && wanted && duration && track?.duration && Math.abs(track.duration - duration) <= 4;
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
          searchLyrics(query).then(show).catch(fail);
        }}
      >
        <input
          aria-label="Artiste et titre"
          placeholder="Artiste et titre"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button>Chercher</button>
      </form>
      {status && <p role="status">{status}</p>}
      {!title && !song && !wanted && yt.ready && !found.length && <p>Titre introuvable : saisissez-le ci-dessus.</p>}

      {tracks.length > 1 && !pastedLines.length && (
        <select aria-label="Version des paroles" value={track?.id} onChange={(e) => setPicked(Number(e.target.value))}>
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
                  onClick={() => moveTo(yt.player.current!.getCurrentTime() - l.t)}
                >
                  {l.text}
                </button>
              </li>
            ))}
          </ol>
          <div className="offset">
            <output>
              Décalage : {offset < 0 ? "−" : "+"}
              {Math.abs(offset).toFixed(2).replace(".", ",")} s
            </output>
            <button aria-label="Paroles plus tôt de 0,05 s" onClick={() => nudge(-FINE)}>
              −
            </button>
            <input
              type="range"
              aria-label="Décalage des paroles"
              min={center - REACH}
              max={center + REACH}
              step={FINE}
              value={offset}
              onChange={(e) => setOffset(Number(e.target.value))}
            />
            <button aria-label="Paroles plus tard de 0,05 s" onClick={() => nudge(FINE)}>
              +
            </button>
            <small>Paroles plus tôt</small>
            <small>Paroles plus tard</small>
          </div>
          <button className="main" onClick={save}>
            C'est calé, jouer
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
