import { useEffect, useMemo, useRef, useState } from "react";
import { aimLine } from "./aim";
import { Karaoke, Words } from "./Bars";
import type { Play } from "./history";
import { NextIcon, OkIcon, PauseIcon, PlayIcon, RetryIcon, SettingsIcon, SingIcon } from "./icons";
import { canRecord, saveWantsRecord, useRecorder, useReplay, wantsRecord } from "./recorder";
import { syllables } from "./rhythm";
import type { Song } from "./songs";
import { toWords, type Line } from "./text";
import { lineStarts, volumes } from "./voice";
import type { useYouTube } from "./youtube";

const isSung = (l: Line) => toWords(l.text).length > 0;
export const canSingAll = (lines: Line[], shown: number) => lines.filter(isSung).length > shown;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

type Props = {
  song: Song;
  /** Lignes affichées avant de tout cacher. */
  shown: number;
  yt: ReturnType<typeof useYouTube>;
  onPlay: (play: Omit<Play, "song" | "video">) => void;
  onBack: () => void;
};

/** Toute la chanson de mémoire : la vidéo donne le départ puis s'arrête, on chante la suite seul et on relève ses erreurs. */
export function WholeSong({ song, shown, yt, onPlay, onBack }: Props) {
  const { lines, offset } = song;
  const hidden = lines.flatMap((l, i) => (isSung(l) ? [i] : [])).slice(shown);
  // Coupe juste avant la première ligne cachée : le chanteur ne doit pas la souffler.
  const cut = lines[hidden[0]].t + offset - 0.3;

  const [step, setStep] = useState<"ready" | "intro" | "sing" | "where" | "done">("ready");
  /** Dernière ligne chantée. */
  const [last, setLast] = useState(hidden.at(-1)!);
  const [missed, setMissed] = useState(new Set<number>());
  // Après un retour au début, YouTube renvoie un instant l'ancienne position.
  const [armed, setArmed] = useState(false);
  const sung = hidden.filter((i) => i <= last);

  const [record, setRecord] = useState(wantsRecord);
  const recorder = useRecorder();
  const { take } = recorder;
  const replay = useReplay(take);
  const levels = useMemo(() => take && volumes(take.sound.getChannelData(0), take.sound.sampleRate), [take]);
  // Sans la vidéo, rien ne dit quand chaque ligne a été chantée : c'est une estimation.
  const starts = useMemo(
    () =>
      levels &&
      lineStarts(
        levels,
        sung.map((i) => syllables(lines[i].text)),
      ),
    [levels, last],
  );

  const play = async () => {
    replay.stop();
    setStep("intro");
    setMissed(new Set());
    setArmed(false);
    if (record) {
      yt.player.current?.pauseVideo();
      if (!(await recorder.ask())) return;
    }
    // Une longue introduction ne sert à rien : on part juste avant la première ligne.
    yt.player.current?.seekTo(Math.max(0, lines.find(isSung)!.t + offset - 5), true);
    yt.player.current?.playVideo();
  };
  useEffect(() => () => yt.player.current?.pauseVideo(), []);
  useEffect(() => {
    if (step !== "intro" || !yt.playing) return;
    if (yt.time < cut) return setArmed(true);
    if (!armed) return;
    yt.player.current?.pauseVideo();
    recorder.start();
    setStep("sing");
  }, [yt.playing, yt.time]);

  // Le bilan s'enregistre à la fin, puis se corrige à chaque ligne touchée.
  const date = useRef(0);
  useEffect(() => {
    if (step !== "done") date.current = 0;
    else {
      date.current ||= Date.now();
      const wrong = sung.filter((i) => missed.has(i));
      onPlay({
        date: date.current,
        right: sung.length - wrong.length,
        total: sung.length,
        whole: { from: sung[0], to: last, missed: wrong.map((i) => aimLine(lines, i)) },
      });
    }
  }, [step, missed]);

  const finish = (line: number) => {
    setLast(line);
    setStep("done");
  };
  const toggle = (i: number) => {
    const next = new Set(missed);
    if (!next.delete(i)) next.add(i);
    setMissed(next);
  };

  if (step === "ready")
    return (
      <section className="lyrics briefing">
        <h2>Chanson entière de mémoire</h2>
        <ol>
          <li>La vidéo joue le début, puis s'arrête.</li>
          <li>Vous chantez toute la suite seul, sans musique ni paroles.</li>
          <li>Touchez « J'ai fini », puis indiquez jusqu'où vous avez chanté.</li>
          <li>
            {record
              ? "Réécoutez-vous avec les paroles sous les yeux, et touchez les lignes ratées."
              : "Les paroles s'affichent : touchez les lignes ratées."}
          </li>
        </ol>
        {canRecord() && (
          <label className="check record">
            <input
              type="checkbox"
              checked={record}
              onChange={(e) => {
                setRecord(e.target.checked);
                saveWantsRecord(e.target.checked);
              }}
            />
            <span>M'enregistrer pour me réécouter</span>
          </label>
        )}
        <div className="warning">
          <strong>À savoir</strong>
          <ul>
            <li>Le site ne corrige pas : c'est vous qui repérez vos erreurs.</li>
            {record && (
              <>
                <li>À la réécoute, le début de chaque ligne est estimé : il peut tomber un peu à côté.</li>
                <li>L'enregistrement reste sur cet appareil et s'efface quand vous quittez la chanson.</li>
              </>
            )}
          </ul>
        </div>
        <button className="main sing" disabled={!yt.ready} onClick={play}>
          <SingIcon /> Commencer
        </button>
      </section>
    );

  if (step === "intro")
    return (
      <section className="lyrics">
        {recorder.state === "asking" && <p role="status">Autorisez le micro pour commencer.</p>}
        {recorder.state === "refused" && (
          <p className="error">Le micro n'est pas accessible : vous chanterez sans enregistrement.</p>
        )}
        <Karaoke
          lines={lines}
          time={armed ? yt.time - offset : 0}
          hiddenFrom={(i) => (hidden.includes(i) ? 0 : undefined)}
        />
        <p>La vidéo va s'arrêter : vous chanterez la suite sans elle.</p>
      </section>
    );

  if (step === "sing")
    return (
      <section className="lyrics">
        <h2 role="status">À vous, jusqu'à la fin !</h2>
        <p>Chantez la suite de mémoire, à votre rythme. N'attendez pas les passages sans paroles.</p>
        {recorder.state === "on" && <p className="recording">Enregistrement</p>}
        <button
          className="main"
          onClick={() => {
            // La vidéo a pu être relancée à la main.
            yt.player.current?.pauseVideo();
            recorder.stop();
            setStep("where");
          }}
        >
          <OkIcon /> J'ai fini
        </button>
        <button onClick={play}>
          <RetryIcon /> Recommencer
        </button>
      </section>
    );

  if (step === "where")
    return (
      <section className="lyrics">
        <h2>Jusqu'où avez-vous chanté ?</h2>
        <button className="main" onClick={() => finish(hidden.at(-1)!)}>
          <NextIcon /> Jusqu'à la fin
        </button>
        <p>Sinon, touchez la dernière ligne que vous avez chantée.</p>
        <ol className="sync check-lines">
          {hidden.map((i) => (
            <li key={i}>
              <button onClick={() => finish(i)}>
                <Words line={lines[i]} />
              </button>
            </li>
          ))}
        </ol>
      </section>
    );

  const good = sung.filter((i) => !missed.has(i)).length;
  const now = replay.playing && starts ? sung[starts.findLastIndex((t) => t <= replay.at + 0.3)] : undefined;
  const listen = (from: number) => {
    yt.player.current?.pauseVideo();
    replay.play(from);
  };
  return (
    <section className="lyrics">
      <h2 role="status">{`${good} lignes sur ${sung.length}, soit ${Math.round((100 * good) / sung.length)} %`}</h2>
      <div className="row">
        <button className="main" onClick={play}>
          <RetryIcon /> Recommencer
        </button>
        <button onClick={onBack}>
          <SettingsIcon /> Changer les réglages
        </button>
      </div>
      {recorder.state === "decoding" && <p role="status">Préparation de la réécoute…</p>}
      {recorder.state === "silent" && (
        <p className="error">Le micro n'a rien enregistré. Une autre application l'utilise peut-être.</p>
      )}
      <p>
        Touchez les paroles des lignes ratées.
        {take && " ▶ vous amène à peu près au début d'une ligne ; ajustez avec −5 s et +5 s."}
      </p>
      <ol className="sync check-lines">
        {sung.map((i, n) => (
          <li key={i}>
            <button className={i === now ? "now" : ""} aria-pressed={missed.has(i)} onClick={() => toggle(i)}>
              <Words line={lines[i]} />
            </button>
            {starts && (
              <button aria-label={`Réécouter à partir de : ${lines[i].text}`} onClick={() => listen(starts[n] - 0.5)}>
                <PlayIcon />
              </button>
            )}
          </li>
        ))}
      </ol>
      {take && (
        <div className="replay" role="group" aria-label="Réécoute">
          <button aria-label="Reculer de 5 secondes" onClick={() => listen(replay.at - 5)}>
            −5 s
          </button>
          <button className="main" onClick={() => (replay.playing ? replay.stop() : listen(replay.at))}>
            {replay.playing ? <PauseIcon /> : <PlayIcon />} {replay.playing ? "Pause" : "Écouter"}
          </button>
          <button aria-label="Avancer de 5 secondes" onClick={() => listen(replay.at + 5)}>
            +5 s
          </button>
          <small>
            {clock(replay.at)} / {clock(take.sound.duration)}
          </small>
        </div>
      )}
    </section>
  );
}
