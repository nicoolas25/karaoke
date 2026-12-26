import { useEffect, useRef, useState } from "react";

const KEY = "enregistrer";
export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && !!window.MediaRecorder;
export const wantsRecord = () => canRecord() && localStorage.getItem(KEY) === "oui";
export const saveWantsRecord = (on: boolean) => localStorage.setItem(KEY, on ? "oui" : "non");

/** Fréquence suffisante pour une voix, et mémoire divisée par deux. */
const RATE = 24000;

/** Voix enregistrée, gardée en mémoire seulement : elle disparaît avec la page. */
export type Take = {
  sound: AudioBuffer;
  /** Pour ramener une voix faible à un volume normal. */
  gain: number;
};
type State = "off" | "asking" | "waiting" | "on" | "refused" | "decoding" | "silent" | "ready";

/** Micro sans les filtres d'appel téléphonique : ils abîment le chant, et peuvent baisser la musique. */
export const openMic = () =>
  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
export const free = (stream: MediaStream) => stream.getTracks().forEach((t) => t.stop());

/** Enregistre le micro, demandé avant la chanson et mis en route quand la vidéo s'arrête. */
export function useRecorder() {
  const [state, setState] = useState<State>("off");
  const [take, setTake] = useState<Take | null>(null);
  const live = useRef<MediaRecorder | null>(null);
  const alive = useRef(true);
  /** Numéro de la dernière demande : une plus ancienne est abandonnée. */
  const asked = useRef(0);

  const release = () => {
    const recorder = live.current;
    live.current = null;
    if (!recorder) return;
    recorder.onstop = null;
    if (recorder.state !== "inactive") recorder.stop();
    free(recorder.stream);
  };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      release();
    };
  }, []);

  /** Demande le micro ; on chante sans lui s'il est refusé. Rend false si l'écran a changé entre-temps. */
  const ask = async (): Promise<boolean> => {
    release();
    setTake(null);
    setState("asking");
    const turn = ++asked.current;
    const current = () => alive.current && turn === asked.current;
    try {
      const stream = await openMic();
      if (!current()) {
        free(stream);
        return false;
      }
      live.current = new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
      setState("waiting");
    } catch {
      if (current()) setState("refused");
    }
    return current();
  };

  const start = () => {
    if (live.current?.state !== "inactive") return;
    live.current.start();
    setState("on");
  };

  /** Coupe le micro et prépare la réécoute. */
  const stop = () => {
    const recorder = live.current;
    if (recorder?.state !== "recording") {
      release();
      return setState((s) => (s === "waiting" ? "off" : s));
    }
    setState("decoding");
    recorder.ondataavailable = async ({ data }) => {
      release();
      try {
        const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await data.arrayBuffer());
        const peak = sound.getChannelData(0).reduce((max, v) => Math.max(max, Math.abs(v)), 0);
        if (!alive.current) return;
        if (peak < 0.003) return setState("silent");
        setTake({ sound, gain: Math.min(12, 0.9 / peak) });
        setState("ready");
      } catch {
        if (alive.current) setState("silent");
      }
    };
    recorder.stop();
  };
  /** Micro ouvert, pour l'écouter en même temps. */
  const stream = () => live.current?.stream;
  return { state, take, ask, start, stop, stream };
}

/** Lecture de l'enregistrement, à partir de n'importe quel instant. */
export function useReplay(take: Take | null) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const now = useRef<{ context: AudioContext; source?: AudioBufferSourceNode; zero: number } | null>(null);

  const stop = () => {
    const source = now.current?.source;
    if (source) {
      source.onended = null;
      source.stop();
      now.current!.source = undefined;
    }
    setPlaying(false);
  };
  useEffect(() => {
    setAt(0);
    setPlaying(false);
    return () => {
      now.current?.context.close();
      now.current = null;
    };
  }, [take]);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => now.current && setAt(now.current.context.currentTime - now.current.zero), 100);
    return () => clearInterval(timer);
  }, [playing]);

  const play = (from: number) => {
    if (!take) return;
    stop();
    const start = Math.max(0, Math.min(from, take.sound.duration - 0.1));
    now.current ??= { context: new AudioContext(), zero: 0 };
    const { context } = now.current;
    void context.resume();
    const source = context.createBufferSource();
    const volume = context.createGain();
    source.buffer = take.sound;
    volume.gain.value = take.gain;
    source.connect(volume).connect(context.destination);
    source.onended = () => {
      stop();
      setAt(0);
    };
    source.start(0, start);
    now.current.source = source;
    now.current.zero = context.currentTime - start;
    setAt(start);
    setPlaying(true);
  };
  return { at, playing, play, stop };
}
