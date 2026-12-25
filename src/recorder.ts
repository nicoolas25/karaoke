import { useEffect, useRef, useState } from "react";
import { addMark, locate, type Mark } from "./marks";
import type { useYouTube } from "./youtube";

const KEY = "enregistrer";
export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && !!window.MediaRecorder;
export const wantsRecord = () => canRecord() && localStorage.getItem(KEY) === "oui";
export const saveWantsRecord = (on: boolean) => localStorage.setItem(KEY, on ? "oui" : "non");

/** Fréquence suffisante pour une voix, et mémoire divisée par deux. */
const RATE = 24000;

/** Voix enregistrée, gardée en mémoire seulement : elle disparaît avec la page. */
export type Take = {
  sound: AudioBuffer;
  marks: Mark[];
  /** Pour ramener une voix faible à un volume normal. */ gain: number;
};

type Session = {
  recorder: MediaRecorder;
  chunks: Blob[];
  marks: Mark[];
  /** Secondes enregistrées avant la dernière pause, et instant de la reprise. */
  past: number;
  since: number;
};
type State = "off" | "asking" | "on" | "refused" | "decoding" | "silent" | "ready";

/** Enregistre le micro tant que la vidéo joue, et retient où en était la vidéo. */
export function useRecorder(yt: ReturnType<typeof useYouTube>) {
  const [state, setState] = useState<State>("off");
  const [take, setTake] = useState<Take | null>(null);
  const live = useRef<Session | null>(null);

  const release = () => {
    const recorder = live.current?.recorder;
    live.current = null;
    if (!recorder) return;
    recorder.onstop = null;
    if (recorder.state !== "inactive") recorder.stop();
    recorder.stream.getTracks().forEach((t) => t.stop());
  };
  const alive = useRef(true);
  /** Numéro de la dernière demande : une plus ancienne est abandonnée. */
  const asked = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      release();
    };
  }, []);

  /** Demande le micro ; la chanson continue sans lui s'il est refusé. Rend false si l'écran a changé entre-temps. */
  const start = async (): Promise<boolean> => {
    release();
    setTake(null);
    setState("asking");
    const turn = ++asked.current;
    const current = () => alive.current && turn === asked.current;
    try {
      // Les filtres d'appel téléphonique abîment le chant, et peuvent baisser la musique.
      const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
      const stream = await navigator.mediaDevices.getUserMedia({ audio });
      if (!current()) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
      const session: Session = { recorder, chunks: [], marks: [], past: 0, since: 0 };
      recorder.ondataavailable = (e) => session.chunks.push(e.data);
      recorder.onstart = recorder.onresume = () => (session.since = performance.now());
      recorder.onpause = () => {
        session.past += (performance.now() - session.since) / 1000;
        session.since = 0;
      };
      live.current = session;
      setState("on");
    } catch {
      if (current()) setState("refused");
    }
    return current();
  };

  // L'enregistrement suit la vidéo : une pause ou un chargement le met en pause aussi.
  useEffect(() => {
    const recorder = live.current?.recorder;
    if (state !== "on" || !recorder) return;
    if (yt.playing && recorder.state === "inactive") recorder.start();
    else if (yt.playing && recorder.state === "paused") recorder.resume();
    else if (!yt.playing && recorder.state === "recording") recorder.pause();
  }, [state, yt.playing]);
  useEffect(() => {
    const session = live.current;
    if (!session?.since || session.recorder.state !== "recording") return;
    addMark(session.marks, { rec: session.past + (performance.now() - session.since) / 1000, video: yt.time });
  }, [yt.time]);

  /** Coupe le micro et prépare la réécoute. */
  const stop = () => {
    const session = live.current;
    if (!session) return;
    const { recorder, marks, chunks } = session;
    if (recorder.state === "inactive") {
      release();
      return setState("off");
    }
    setState("decoding");
    recorder.onstop = async () => {
      release();
      try {
        const data = await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer();
        const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(data);
        const peak = sound.getChannelData(0).reduce((max, v) => Math.max(max, Math.abs(v)), 0);
        if (!alive.current) return;
        if (peak < 0.003) return setState("silent");
        setTake({ sound, marks, gain: Math.min(12, 0.9 / peak) });
        setState("ready");
      } catch {
        if (alive.current) setState("silent");
      }
    };
    recorder.stop();
  };
  return { state, take, start, stop };
}

/** Réécoute par lignes : `spans` donne le début et la fin de chacune dans la vidéo. */
export function useReplay(take: Take | null, spans: Map<number, [from: number, to: number]>) {
  /** Ligne qu'on entend. */
  const [line, setLine] = useState<number>();
  const now = useRef<{ context: AudioContext; source?: AudioBufferSourceNode } | null>(null);

  const stop = () => {
    const source = now.current?.source;
    if (source) {
      source.onended = null;
      source.stop();
      now.current!.source = undefined;
    }
    setLine(undefined);
  };
  useEffect(
    () => () => {
      now.current?.context.close();
      now.current = null;
    },
    [take],
  );

  const placeOf = (i: number) => {
    const span = spans.get(i);
    return take && span ? locate(take.marks, take.sound.duration, ...span) : null;
  };
  /** Joue les lignes à la suite. */
  const play = (lines: number[]) => {
    stop();
    const [first, ...rest] = lines.filter(placeOf);
    if (first === undefined || !take) return;
    const { context } = (now.current ??= { context: new AudioContext() });
    void context.resume();
    const [from, to] = placeOf(first)!;
    const source = context.createBufferSource();
    const volume = context.createGain();
    source.buffer = take.sound;
    volume.gain.value = take.gain;
    source.connect(volume).connect(context.destination);
    source.onended = () => (rest.length ? play(rest) : stop());
    source.start(0, from, Math.max(0.1, to - from));
    now.current.source = source;
    setLine(first);
  };
  return { line, play, stop, has: (i: number) => !!placeOf(i) };
}
