import { useEffect, useRef, useState, type FormEvent } from "react";
import { searchLyrics, type Track } from "../lyrics";
import { toWords } from "../text";
import { follow, type Verdict } from "./suivi";
import type { Answer, Ask } from "./worker";

const LABEL: Record<Verdict, string> = { attente: "", bon: "", écart: "Autre chose entendu", flou: "Mal entendu" };
const fr = (n: number, digits = 1) => n.toFixed(digits).replace(".", ",");

type Mic = { stream: MediaStream; context: AudioContext; lock?: WakeLockSentinel };

/** Page d'essai : le téléphone sait-il suivre la voix et repérer les écarts avec les paroles ? */
export function Trial() {
  const [query, setQuery] = useState("");
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [lyrics, setLyrics] = useState("");
  const [masked, setMasked] = useState(false);
  const [error, setError] = useState("");

  const [model, setModel] = useState<"none" | "loading" | "ready">("none");
  const [progress, setProgress] = useState(0);
  const [loadTime, setLoadTime] = useState(0);
  const [step, setStep] = useState<"choose" | "sing" | "ending" | "done">("choose");
  const [text, setText] = useState("");
  const [speed, setSpeed] = useState({ late: 0, worst: 0, busy: 0, heard: 0 });

  const worker = useRef<Worker | null>(null);
  const mic = useRef<Mic | null>(null);
  const send = (ask: Ask) => worker.current?.postMessage(ask);

  const closeMic = () => {
    mic.current?.stream.getTracks().forEach((t) => t.stop());
    void mic.current?.context.close();
    void mic.current?.lock?.release();
    mic.current = null;
  };
  useEffect(
    () => () => {
      closeMic();
      worker.current?.terminate();
    },
    [],
  );

  const search = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      setTracks((await searchLyrics(query)).slice(0, 5));
    } catch {
      setError("La recherche de paroles ne répond pas. Vous pouvez coller les paroles.");
    }
  };
  const choose = (t: Track) => {
    setLyrics(t.syncedLyrics!.replace(/^(\[[^\]]*\]\s*)+/gm, ""));
    setTracks(null);
  };

  const load = () => {
    setError("");
    setModel("loading");
    worker.current?.terminate();
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.onerror = () => {
      setError("Le moteur de reconnaissance n'a pas démarré.");
      setModel("none");
    };
    w.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ("progress" in data) setProgress(data.progress);
      else if ("ready" in data) {
        setLoadTime(data.seconds);
        setModel("ready");
      } else if ("error" in data) {
        closeMic();
        setError(data.error);
        setModel("none");
        setStep("choose");
      } else {
        if (data.text) setText((t) => t + data.text);
        setSpeed((s) => ({ ...data, worst: Math.max(s.worst, data.late) }));
        if (data.over) setStep("done");
      }
    };
    send({ load: new URL("voix/", document.baseURI).href });
  };

  const start = async () => {
    setError("");
    try {
      const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
      const stream = await navigator.mediaDevices.getUserMedia({ audio });
      const context = new AudioContext({ sampleRate: 16000 });
      mic.current = { stream, context };
      await context.audioWorklet.addModule("voix-micro.js");
      const node = new AudioWorkletNode(context, "micro");
      send({ start: true });
      node.port.onmessage = (e) => send({ sound: e.data });
      context.createMediaStreamSource(stream).connect(node).connect(context.destination);
      // L'écran ne doit pas s'éteindre pendant qu'on chante.
      mic.current.lock = await navigator.wakeLock?.request("screen").catch(() => undefined);
      setText("");
      setSpeed({ late: 0, worst: 0, busy: 0, heard: 0 });
      setStep("sing");
    } catch {
      closeMic();
      setError("Le micro n'est pas accessible.");
    }
  };
  const stop = () => {
    closeMic();
    send({ stop: true });
    setStep("ending");
  };

  const lines = lyrics.split("\n").filter((l) => toWords(l).length);
  const over = step === "done";
  const followed = step === "choose" ? [] : follow(lines, text, over);
  const count = (v: Verdict) => followed.filter((f) => f.verdict === v).length;
  /** Première ligne pas encore jugée : gardée à l'écran. */
  const current = followed.findIndex((f) => f.verdict === "attente");
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    list.current?.children[current]?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [current]);

  const summary =
    `${count("bon")} lignes bonnes, ${count("écart")} écarts, ${count("flou")} mal entendues. ` +
    `Calcul : ${fr(speed.busy / (speed.heard || 1), 2)} s par seconde de chant. ` +
    `Plus grand retard : ${fr(speed.worst)} s. Préparation : ${fr(loadTime)} s.`;

  return (
    <main className="trial">
      <h2>Essai : suivre la voix</h2>
      <p>
        Chantez sans musique : la page compare ce qu'elle entend aux paroles. Tout se passe sur votre téléphone, votre
        voix n'est ni envoyée ni enregistrée.
      </p>
      {error && <p className="error">{error}</p>}

      {step === "choose" && (
        <>
          <form className="row" onSubmit={search}>
            <input
              aria-label="Titre et artiste"
              placeholder="Titre et artiste"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button disabled={!query.trim()}>Chercher</button>
          </form>
          {tracks?.length === 0 && <p>Aucune parole trouvée. Vous pouvez les coller ci-dessous.</p>}
          {tracks?.map((t) => (
            <button key={t.id} onClick={() => choose(t)}>
              {t.trackName} · {t.artistName}
            </button>
          ))}
          <textarea
            aria-label="Paroles, une phrase par ligne"
            placeholder="Paroles, une phrase par ligne"
            value={lyrics}
            onChange={(e) => setLyrics(e.target.value)}
          />
          <label className="check">
            <input type="checkbox" checked={masked} onChange={(e) => setMasked(e.target.checked)} />
            <span>Cacher les paroles jusqu'à ce qu'elles soient chantées</span>
          </label>
          {model === "none" && (
            <button className="main" onClick={load}>
              Préparer (85 Mo, une seule fois)
            </button>
          )}
          {model === "loading" && (
            <p role="status">
              {progress > 0 && progress < 0.99 ? `Téléchargement : ${Math.round(progress * 100)} %` : "Préparation…"}
              <progress value={progress} />
            </p>
          )}
          {model === "ready" && (
            <button className="main" disabled={!lines.length} onClick={start}>
              Chanter depuis la première ligne
            </button>
          )}
        </>
      )}

      {step === "sing" && (
        <button className="main" onClick={stop}>
          J'ai fini
        </button>
      )}
      {step === "ending" && <p role="status">Dernières paroles…</p>}
      {over && (
        <>
          <p role="status">{summary}</p>
          <div className="row">
            <button className="main" onClick={start}>
              Recommencer
            </button>
            <button onClick={() => setStep("choose")}>Autre chanson</button>
          </div>
        </>
      )}
      {step !== "choose" && (
        <ol ref={list}>
          {followed.map((f, i) => (
            <li key={i} className={f.verdict}>
              {masked && f.verdict === "attente"
                ? "· · ·"
                : f.words.map((w, k) => (
                    <span key={k}>
                      <span className={f.verdict === "bon" && !w.sure ? "doubt" : ""}>{w.text}</span>{" "}
                    </span>
                  ))}
              {(LABEL[f.verdict] || f.words.some((w) => !w.sure && f.verdict === "bon")) && (
                <small>
                  {LABEL[f.verdict] || "Entendu"} : {f.heard || "rien"}
                </small>
              )}
            </li>
          ))}
        </ol>
      )}
      <small>
        Reconnaissance vocale : modèle français de <a href="https://huggingface.co/Banafo/Kroko-ASR">Kroko ASR</a>{" "}
        (CC BY-SA), converti par <a href="https://github.com/k2-fsa/sherpa-onnx">sherpa-onnx</a>.
      </small>
    </main>
  );
}
