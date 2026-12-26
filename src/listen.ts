import { useEffect, useMemo, useRef, useState } from "react";
import { BIG, CACHE } from "./ear";
import type { Answer, Ask } from "./ear.worker";
import type { Piece } from "./fill";
import { canRecord } from "./recorder";

/** Où sert la voix : suivre la chanson entière, ou remplir les mots manquants. */
type Use = "suivre" | "remplir";
export const canListen = () =>
  canRecord() && "caches" in window && "AudioWorkletNode" in window && "WebAssembly" in window;
export const wantsListen = (use: Use) => canListen() && localStorage.getItem(use) === "oui";
export const saveWantsListen = (use: Use, on: boolean) => localStorage.setItem(use, on ? "oui" : "non");

const base = () => new URL("voix/", document.baseURI).href;
/** Le modèle est-il déjà sur l'appareil ? */
const isKept = async () => !!(await (await caches.open(CACHE)).match(base() + BIG));

/** Reconnaît ce qui est chanté au micro, sur l'appareil. */
export function useListen() {
  const [state, setState] = useState<"off" | "loading" | "ready" | "failed">("off");
  const [progress, setProgress] = useState(0);
  const [kept, setKept] = useState(false);
  useEffect(() => {
    if (canListen()) isKept().then(setKept, () => {});
  }, []);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const text = useMemo(() => pieces.map((p) => p.text).join(""), [pieces]);
  /** Durée du son écouté, en secondes. */
  const seconds = useRef(0);
  /** Tout ce qui a été chanté a été traité. */
  const [over, setOver] = useState(false);
  const worker = useRef<Worker | null>(null);
  const live = useRef<{ context: AudioContext; lock?: WakeLockSentinel } | null>(null);
  /** Numéro du dernier chant : les réponses d'un chant abandonné sont ignorées. */
  const turn = useRef(0);
  const send = (ask: Ask) => worker.current?.postMessage(ask);

  const close = () => {
    void live.current?.context.close();
    void live.current?.lock?.release();
    live.current = null;
  };
  const quit = () => {
    close();
    worker.current?.terminate();
    worker.current = null;
  };
  useEffect(() => quit, []);

  const load = () => {
    if (worker.current) return;
    setState("loading");
    setProgress(0);
    const fail = () => {
      quit();
      setOver(true);
      setState("failed");
    };
    // Demande au navigateur de ne pas effacer le modèle quand la place manque.
    void navigator.storage?.persist?.().catch(() => {});
    const w = new Worker(new URL("./ear.worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.onerror = fail;
    w.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ("error" in data) fail();
      else if ("progress" in data) setProgress(data.progress);
      else if ("ready" in data) setState("ready");
      else if (data.turn === turn.current) {
        if (data.pieces.length) setPieces((p) => [...p, ...data.pieces]);
        if (data.over) setOver(true);
      }
    };
    send({ load: base() });
  };

  /** Écoute un micro déjà ouvert. */
  const start = async (stream: MediaStream) => {
    close();
    setPieces([]);
    seconds.current = 0;
    setOver(false);
    send({ start: ++turn.current });
    const context = new AudioContext({ sampleRate: 16000 });
    const session: NonNullable<typeof live.current> = { context };
    live.current = session;
    await context.audioWorklet.addModule("voix-micro.js");
    if (live.current !== session) return;
    const node = new AudioWorkletNode(context, "micro");
    node.port.onmessage = (e) => {
      if (live.current !== session) return;
      seconds.current += e.data.length / context.sampleRate;
      send({ sound: e.data });
    };
    context.createMediaStreamSource(stream).connect(node).connect(context.destination);
    // L'écran ne doit pas s'éteindre pendant qu'on chante.
    const lock = await navigator.wakeLock?.request("screen").catch(() => undefined);
    if (live.current === session) session.lock = lock;
    else void lock?.release();
  };
  const stop = () => {
    close();
    send({ stop: true });
  };
  return { state, progress, kept, pieces, text, seconds, over, load, start, stop, close };
}
export type Ear = ReturnType<typeof useListen>;
