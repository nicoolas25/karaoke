import { useEffect, useMemo, useRef, useState } from "react";
import { aimLine } from "./aim";
import { Karaoke, Words } from "./Bars";
import { follow, type Followed } from "./follow";
import type { Play } from "./history";
import { DownloadIcon, NextIcon, OkIcon, PauseIcon, PlayIcon, RetryIcon, SettingsIcon, SingIcon } from "./icons";
import { RULES } from "./rules";
import { canListen, saveWantsListen, wantsListen, type Ear } from "./listen";
import { canRecord, saveWantsRecord, useRecorder, useReplay, wantsRecord } from "./recorder";
import { syllables } from "./rhythm";
import type { Song } from "./songs";
import { stopLine } from "./stop";
import { toWords, type Line } from "./text";
import { sameLine } from "./wiki";
import { lineStarts, sungTime, volumes } from "./voice";
import type { useYouTube } from "./youtube";

const isSung = (l: Line) => toWords(l.text).length > 0;
export const canSingAll = (lines: Line[], shown: number) => lines.filter(isSung).length > shown;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

type Props = {
  song: Song;
  /** Lignes affichées avant de tout cacher. */
  shown?: number;
  yt: ReturnType<typeof useYouTube>;
  onPlay?: (play: Omit<Play, "song" | "video">) => void;
  /** Reconnaissance vocale, partagée avec le jeu. */
  ear: Ear;
  onBack?: () => void;
  /** Tour d'un joueur dans un match : la première erreur, jugée par les autres, y met fin. */
  turn?: {
    player: string;
    /** Première ligne à chanter de mémoire. */
    from: number;
    /** Mots à trouver pour passer en tête ; null pour le premier à chanter. */
    goal: number | null;
    onDone: (words: number) => void;
  };
};

/** Toute la chanson de mémoire : la vidéo donne le départ puis s'arrête, on chante la suite seul et on relève ses erreurs. */
export function WholeSong({ song, shown = 0, yt, ear, onPlay, onBack, turn }: Props) {
  const { lines, offset } = song;
  // Comme dans l'émission quand on sait où elle coupe, sauf si le nombre de lignes affichées a été choisi.
  const start = turn?.from ?? (shown === RULES.shown ? sameLine(lines, song.cut) : -1);
  const all = lines.flatMap((l, i) => (isSung(l) ? [i] : []));
  const hidden = start < 0 ? all.slice(shown) : all.filter((i) => i >= start);
  // Coupe juste avant la première ligne cachée : le chanteur ne doit pas la souffler.
  const cut = lines[hidden[0]].t + offset - 0.3;

  const [step, setStep] = useState<"ready" | "intro" | "sing" | "where" | "done">("ready");
  /** Début du chant, puis sa durée en secondes. */
  const began = useRef(0);
  const [length, setLength] = useState(0);
  /** Fin choisie à la main, à la place de celle proposée. */
  const [picked, setPicked] = useState<number | null>(null);
  /** Dernière ligne chantée. */
  const [last, setLast] = useState(hidden.at(-1)!);
  const [missed, setMissed] = useState(new Set<number>());
  /** En match : ligne et rang du premier mot raté. */
  const [wrong, setWrong] = useState<{ line: number; word: number } | null>(null);
  // Après un retour au début, YouTube renvoie un instant l'ancienne position.
  const [armed, setArmed] = useState(false);
  const sung = hidden.filter((i) => i <= last);

  const [record, setRecord] = useState(wantsRecord);
  const recorder = useRecorder();
  const { take } = recorder;
  const replay = useReplay(take);

  const [listen, setListen] = useState(() => wantsListen("suivre"));
  const { kept } = ear;
  // Déjà sur l'appareil : se prépare tout seul. Sinon, le téléchargement se demande.
  useEffect(() => {
    if (listen && kept) ear.load();
  }, [listen, kept]);
  /** La voix a été suivie pendant ce chant. */
  const [heard, setHeard] = useState(false);
  const following = useMemo(
    () =>
      follow(
        (step === "done" ? sung : hidden).map((i) => lines[i].text),
        ear.text,
        step === "done",
      ),
    [ear.text, step, last],
  );
  const judged = following.flatMap((f, n) => (f.verdict === "attente" ? [] : [{ ...f, line: hidden[n] }]));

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
    setWrong(null);
    setArmed(false);
    setHeard(false);
    setPicked(null);
    if (record || listen) {
      yt.player.current?.pauseVideo();
      if (!(await recorder.ask())) return;
    }
    // Une longue introduction ne sert à rien : on part juste avant la première ligne.
    yt.player.current?.seekTo(Math.max(0, lines.find(isSung)!.t + offset - 5), true);
    yt.player.current?.playVideo();
  };
  useEffect(
    () => () => {
      yt.player.current?.pauseVideo();
      ear.close();
    },
    [],
  );
  useEffect(() => {
    if (step !== "intro" || !yt.playing) return;
    if (yt.time < cut) return setArmed(true);
    if (!armed) return;
    yt.player.current?.pauseVideo();
    if (record) recorder.start();
    const stream = recorder.stream();
    if (listen && ear.state === "ready" && stream) {
      setHeard(true);
      void ear.start(stream);
    }
    began.current = performance.now();
    setStep("sing");
  }, [yt.playing, yt.time]);

  // Le bilan s'enregistre à la fin, puis se corrige à chaque ligne touchée.
  const date = useRef(0);
  useEffect(() => {
    if (turn) return;
    if (step !== "done") date.current = 0;
    else {
      date.current ||= Date.now();
      const wrong = sung.filter((i) => missed.has(i));
      onPlay?.({
        date: date.current,
        right: sung.length - wrong.length,
        total: sung.length,
        whole: { from: sung[0], to: last, missed: wrong.map((i) => aimLine(lines, i)) },
      });
    }
  }, [step, missed]);

  const finish = (line: number) => {
    setLast(line);
    if (heard) {
      const all = hidden.filter((i) => i <= line);
      const verdicts = follow(
        all.map((i) => lines[i].text),
        ear.text,
        true,
      );
      setMissed(new Set(all.filter((_, n) => verdicts[n].verdict === "écart")));
      const first = verdicts.findIndex((v) => v.verdict === "écart");
      if (first >= 0) setWrong(firstMiss(all[first], verdicts[first]));
    }
    setStep("done");
  };
  const toggle = (i: number) => {
    const next = new Set(missed);
    if (!next.delete(i)) next.add(i);
    setMissed(next);
  };

  /** Premier mot douteux d'une ligne, au compte de l'émission. */
  const firstMiss = (line: number, { words }: Followed) => {
    const sure = words.findIndex((w) => !w.sure);
    return {
      line,
      word: toWords(
        words
          .slice(0, Math.max(0, sure))
          .map((w) => w.text)
          .join(" "),
      ).length,
    };
  };
  const goal = turn?.goal != null && <p>{turn.goal} mots pour passer en tête.</p>;

  const preparing = listen && ear.state === "loading";
  if (step === "ready")
    return (
      <section className="lyrics briefing">
        <h2>{turn ? `${turn.player}, à vous !` : "Chanson entière de mémoire"}</h2>
        {goal}
        <ol>
          <li>La vidéo joue le début, puis s'arrête.</li>
          <li>Vous chantez toute la suite seul, sans musique ni paroles.</li>
          <li>
            {turn
              ? "À la première erreur, les autres arrêtent le chant."
              : "Touchez « J'ai fini » : le site propose la dernière ligne chantée, à vous de confirmer."}
          </li>
          <li>
            {turn
              ? "Les paroles s'affichent : les autres touchent le premier mot raté."
              : listen
                ? "Les paroles s'affichent, avec les lignes où le site a entendu autre chose : touchez pour corriger."
                : record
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
            <span>{turn ? "Enregistrer, pour vérifier après" : "M'enregistrer pour me réécouter"}</span>
          </label>
        )}
        {canListen() && (
          <label className="check record">
            <input
              type="checkbox"
              checked={listen}
              onChange={(e) => {
                setListen(e.target.checked);
                saveWantsListen("suivre", e.target.checked);
              }}
            />
            <span>{turn ? "Repérer les erreurs pendant le chant" : "Repérer mes erreurs pendant que je chante"}</span>
          </label>
        )}
        {listen && ear.state === "ready" && <p role="status">L'écoute est prête.</p>}
        {listen && ear.state === "failed" && (
          <p className="error">L'écoute n'a pas pu démarrer : vous chanterez sans elle.</p>
        )}
        {(listen || record || !turn) && (
          <div className="warning">
            <strong>À savoir</strong>
            <ul>
              {listen ? (
                <>
                  <li>
                    Le site peut se tromper : {turn ? "les autres joueurs ont" : "c'est vous qui avez"} le dernier mot.
                  </li>
                  <li>Votre voix est analysée sur cet appareil, elle n'est pas envoyée.</li>
                  <li>
                    Reconnaissance vocale : <a href="https://huggingface.co/Banafo/Kroko-ASR">Kroko ASR</a> (CC BY-SA).
                  </li>
                </>
              ) : turn ? null : (
                <li>Le site ne corrige pas : c'est vous qui repérez vos erreurs.</li>
              )}
              {record && (
                <>
                  <li>À la réécoute, le début de chaque ligne est estimé : il peut tomber un peu à côté.</li>
                  <li>L'enregistrement reste sur cet appareil et s'efface quand vous quittez la chanson.</li>
                </>
              )}
            </ul>
          </div>
        )}
        {listen && !kept && ear.state === "off" ? (
          <button className="main sing" onClick={ear.load}>
            <DownloadIcon /> Télécharger l'écoute (86 Mo, une fois)
          </button>
        ) : (
          <button className="main sing" disabled={!yt.ready || preparing} onClick={play}>
            {preparing ? (
              ear.progress > 0 && ear.progress < 0.99 ? (
                `Téléchargement : ${Math.round(ear.progress * 100)} %`
              ) : (
                "Préparation de l'écoute…"
              )
            ) : (
              <>
                <SingIcon /> Commencer
              </>
            )}
          </button>
        )}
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
        {goal}
        <p>Chantez la suite de mémoire, à votre rythme. N'attendez pas les passages sans paroles.</p>
        {recorder.state === "on" && <p className="recording">Enregistrement</p>}
        {heard && (
          <ol className="live" aria-live="off">
            {judged.slice(-4).map((f) => (
              <li key={f.line} data-verdict={f.verdict}>
                <Words line={lines[f.line]} />
              </li>
            ))}
          </ol>
        )}
        <button
          className="main"
          onClick={() => {
            // La vidéo a pu être relancée à la main.
            yt.player.current?.pauseVideo();
            if (heard) ear.stop();
            recorder.stop();
            setLength((performance.now() - began.current) / 1000);
            setStep("where");
          }}
        >
          <OkIcon /> {turn ? "Fini, ou première erreur" : "J'ai fini"}
        </button>
        {!turn && (
          <button onClick={play}>
            <RetryIcon /> Recommencer
          </button>
        )}
      </section>
    );

  if (step === "where" && ((heard && !ear.over) || recorder.state === "decoding"))
    return (
      <section className="lyrics">
        <p role="status">Recherche de la dernière ligne chantée…</p>
      </section>
    );

  // La ligne en cours compte si la moitié de ses mots ont été reconnus.
  const next = following[judged.length];
  const count = judged.length + (next && next.words.filter((w) => w.sure).length * 2 >= next.words.length ? 1 : 0);
  if (step === "where") {
    const guess = heard && count ? hidden[count - 1] : stopLine(lines, hidden, levels ? sungTime(levels) : length);
    const at = hidden.indexOf(picked ?? guess);
    const choices = (from: number, to?: number) => (
      <ol className="sync check-lines">
        {hidden.slice(from, to).map((i) => (
          <li key={i}>
            <button
              className={i === hidden[at] ? "now" : ""}
              aria-current={i === hidden[at] || undefined}
              onClick={() => setPicked(i)}
            >
              <Words line={lines[i]} />
            </button>
          </li>
        ))}
      </ol>
    );
    const before = Math.max(0, at - 2);
    return (
      <section className="lyrics">
        <h2>{turn ? `Où s'est arrêté le chant de ${turn.player} ?` : "Jusqu'où avez-vous chanté ?"}</h2>
        <p>
          {picked !== null
            ? "La ligne en couleur est la dernière chantée."
            : heard && count
              ? "D'après ce que le site a entendu, c'était à la ligne en couleur."
              : `D'après votre temps de chant (${clock(length)}), c'était à peu près à la ligne en couleur.`}
        </p>
        {/* La clé referme le bloc à chaque changement de ligne. */}
        {before > 0 && (
          <details key={`avant ${at}`}>
            <summary>Lignes précédentes ({before})</summary>
            {choices(0, before)}
          </details>
        )}
        {choices(before, at + 1)}
        <div className="row">
          <button disabled={at === 0} onClick={() => setPicked(hidden[at - 1])}>
            − 1 ligne
          </button>
          <button disabled={at === hidden.length - 1} onClick={() => setPicked(hidden[at + 1])}>
            + 1 ligne
          </button>
        </div>
        <button className="main" onClick={() => finish(hidden[at])}>
          <OkIcon /> {turn ? "Arrêt à cette ligne" : "Je me suis arrêté là"}
        </button>
        {at < hidden.length - 1 && (
          <>
            <button onClick={() => finish(hidden.at(-1)!)}>
              <NextIcon /> {turn ? "Chantée jusqu'à la fin" : "J'ai chanté jusqu'à la fin"}
            </button>
            <details key={`après ${at}`}>
              <summary>Voir les paroles restantes ({hidden.length - 1 - at})</summary>
              {choices(at + 1)}
            </details>
          </>
        )}
      </section>
    );
  }

  const good = sung.filter((i) => !missed.has(i)).length;
  const now = replay.playing && starts ? sung[starts.findLastIndex((t) => t <= replay.at + 0.3)] : undefined;
  const replayFrom = (from: number) => {
    yt.player.current?.pauseVideo();
    replay.play(from);
  };
  const size = (i: number) => toWords(lines[i].text).length;
  const points =
    sung.filter((i) => !wrong || i < wrong.line).reduce((sum, i) => sum + size(i), 0) + (wrong ? wrong.word : 0);
  const touch = (i: number, n: number) => {
    if (!turn) return toggle(i);
    setWrong(wrong?.line === i ? null : heard ? firstMiss(i, following[n]) : { line: i, word: 0 });
  };
  return (
    <section className="lyrics">
      <h2 role="status">
        {turn
          ? `${turn.player} : ${points} ${points > 1 ? "mots" : "mot"}`
          : `${good} lignes sur ${sung.length}, soit ${Math.round((100 * good) / sung.length)} %`}
      </h2>
      <div className="row">
        {turn ? (
          <button className="main" onClick={() => turn.onDone(points)}>
            <OkIcon /> Valider
          </button>
        ) : (
          <>
            <button className="main" onClick={play}>
              <RetryIcon /> Recommencer
            </button>
            <button onClick={onBack}>
              <SettingsIcon /> Changer les réglages
            </button>
          </>
        )}
      </div>
      {recorder.state === "decoding" && <p role="status">Préparation de la réécoute…</p>}
      {recorder.state === "silent" && (
        <p className="error">Le micro n'a rien enregistré. Une autre application l'utilise peut-être.</p>
      )}
      <p>
        {turn
          ? "Touchez la ligne de la première erreur, puis le mot raté."
          : heard
            ? "Les lignes où le site a entendu autre chose sont déjà cochées. Touchez une ligne pour corriger."
            : "Touchez les paroles des lignes ratées."}
        {take && " ▶ vous amène à peu près au début d'une ligne ; ajustez avec −5 s et +5 s."}
      </p>
      <ol className="sync check-lines">
        {sung.map((i, n) => (
          <li key={i}>
            <button
              className={i === now ? "now" : ""}
              aria-pressed={turn ? wrong?.line === i : missed.has(i)}
              onClick={() => touch(i, n)}
            >
              <Words line={lines[i]} />
            </button>
            {starts && (
              <button
                aria-label={`Réécouter à partir de : ${lines[i].text}`}
                onClick={() => replayFrom(starts[n] - 0.5)}
              >
                <PlayIcon />
              </button>
            )}
            {heard && <Doubt {...following[n]} />}
            {turn && wrong?.line === i && (
              <div className="same-words" role="group" aria-label="Premier mot raté">
                {toWords(lines[i].text).map((w, k) => (
                  <button
                    key={k}
                    className={k < wrong.word ? "good" : "bad"}
                    aria-pressed={k === wrong.word}
                    onClick={() => setWrong({ line: i, word: k })}
                  >
                    {w}
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
      {take && (
        <div className="replay" role="group" aria-label="Réécoute">
          <button aria-label="Reculer de 5 secondes" onClick={() => replayFrom(replay.at - 5)}>
            −5 s
          </button>
          <button className="main" onClick={() => (replay.playing ? replay.stop() : replayFrom(replay.at))}>
            {replay.playing ? <PauseIcon /> : <PlayIcon />} {replay.playing ? "Pause" : "Écouter"}
          </button>
          <button aria-label="Avancer de 5 secondes" onClick={() => replayFrom(replay.at + 5)}>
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

/** Ce que le site a entendu, quand ce n'est pas clairement la ligne attendue. */
function Doubt({ verdict, words, heard }: Followed) {
  const unsure = words.filter((w) => !w.sure).map((w) => w.text);
  if (!heard) return <small>Rien entendu</small>;
  if (verdict === "bon" && !unsure.length) return null;
  return (
    <small>
      {verdict === "bon"
        ? `À vérifier : « ${unsure.join(" ")} ». Entendu`
        : verdict === "flou"
          ? "Mal entendu"
          : "Entendu"}
      {` : ${heard}`}
    </small>
  );
}
