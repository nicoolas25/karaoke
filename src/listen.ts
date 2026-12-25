import { useEffect, useRef, useState } from "react";
import { BIG, CACHE } from "./ear";
import type { Answer, Ask } from "./ear.worker";

const KEY = "suivre";
export const canListen = () => "caches" in window && "AudioWorkletNode" in window && "WebAssembly" in window;
export const wantsListen = () => canListen() && localStorage.getItem(KEY) === "oui";
export const saveWantsListen = (on: boolean) => localStorage.setItem(KEY, on ? "oui" : "non");

const base = () => new URL("voix/", document.baseURI).href;
/** Le modèle est-il déjà sur l'appareil ? */
export const isKept = async () => !!(await (await caches.open(CACHE)).match(base() + BIG));

/** Reconnaît ce qui est chanté au micro, sur l'appareil. */
export function useListen() {
  const [state, setState] = useState<"off" | "loading" | "ready" | "failed">("off");
  const [progress, setProgress] = useState(0);
  const [text, setText] = useState("");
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
        if (data.text) setText((t) => t + data.text);
        if (data.over) setOver(true);
      }
    };
    send({ load: base() });
  };

  /** Écoute un micro déjà ouvert. */
  const start = async (stream: MediaStream) => {
    close();
    setText("");
    setOver(false);
    send({ start: ++turn.current });
    const context = new AudioContext({ sampleRate: 16000 });
    const session: NonNullable<typeof live.current> = { context };
    live.current = session;
    await context.audioWorklet.addModule("voix-micro.js");
    if (live.current !== session) return;
    const node = new AudioWorkletNode(context, "micro");
    node.port.onmessage = (e) => live.current === session && send({ sound: e.data });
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
  return { state, progress, text, over, load, start, stop };
}
