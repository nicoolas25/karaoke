import { useEffect, useRef, useState } from "react";

export type Player = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getVideoData?(): { title?: string; author?: string };
  destroy(): void;
};

type YTApi = { Player: new (el: HTMLElement, options: object) => Player };
declare global {
  interface Window {
    YT?: YTApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let api: Promise<YTApi> | undefined;
const loadApi = () =>
  (api ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      api = undefined;
      reject(new Error("YouTube est injoignable."));
    };
    document.head.append(script);
  }));

export const videoId = (url: string) =>
  url.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})/)?.[1] ??
  url.trim().match(/^[\w-]{11}$/)?.[0] ??
  null;

const KEY = "cle-youtube";
export const youtubeKey = () => localStorage.getItem(KEY) ?? "";
export const saveYoutubeKey = (key: string) => localStorage.setItem(KEY, key.trim());

/** Première vidéo lisible hors de YouTube. Demande une clé d'API (100 recherches gratuites par jour). */
export async function findVideo(query: string): Promise<string | null> {
  const params = new URLSearchParams({
    key: youtubeKey(),
    part: "id",
    type: "video",
    videoEmbeddable: "true",
    maxResults: "1",
    regionCode: "FR",
    q: query,
  });
  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
  if (!res.ok) throw new Error(res.status === 403 ? "Clé refusée ou quota du jour épuisé." : "Clé YouTube invalide.");
  return (await res.json()).items[0]?.id.videoId ?? null;
}

const errorMessage = (code: number) =>
  code === 101 || code === 150
    ? "Cette vidéo interdit la lecture hors de YouTube. Essayez une autre version."
    : code === 153
      ? "YouTube refuse la lecture : la page doit être ouverte depuis un site web, pas comme fichier."
      : `YouTube ne peut pas lire cette vidéo (erreur ${code}).`;

/** Sans lecture au bout de ce délai (secondes), on propose de recharger la vidéo. */
const PATIENCE = 15;

/** Lecteur YouTube ; `time` est rafraîchi en continu pendant la lecture. */
export function useYouTube(id: string) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [error, setError] = useState("");
  /** YouTube refuse cette vidéo. */
  const [refused, setRefused] = useState(false);
  /** Lecture demandée, mais rien ne vient. */
  const [stuck, setStuck] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** Où reprendre après un rechargement. */
  const target = useRef<number | null>(null);
  const [info, setInfo] = useState({ title: "", author: "", duration: 0 });

  useEffect(() => {
    let alive = true;
    let created: Player | undefined;
    const el = document.createElement("div");
    // La durée n'est souvent connue qu'une fois la lecture lancée.
    const readInfo = () => {
      const { title = "", author = "" } = player.current?.getVideoData?.() ?? {};
      setInfo({ title, author, duration: player.current?.getDuration() ?? 0 });
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = () => {
      clearTimeout(timer);
      setStuck(false);
    };
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setStuck(true), PATIENCE * 1000);
    };
    host.current!.append(el);
    wait();
    loadApi()
      .then((YT) => {
        if (!alive) return;
        created = new YT.Player(el, {
          videoId: id,
          playerVars: { playsinline: 1, rel: 0, cc_load_policy: 0, origin: location.origin },
          events: {
            onReady: () => {
              if (!alive) return;
              // Avant onReady, le lecteur n'a pas encore ses méthodes.
              const { playVideo, pauseVideo, seekTo } = created!;
              created!.playVideo = () => {
                wait();
                playVideo.call(created);
              };
              created!.pauseVideo = () => {
                settle();
                pauseVideo.call(created);
              };
              created!.seekTo = (seconds, ahead) => {
                target.current = seconds;
                seekTo.call(created, seconds, ahead);
              };
              player.current = created!;
              settle();
              readInfo();
              setReady(true);
              // Vidéo rechargée : on reprend où la lecture était demandée.
              if (attempt) {
                if (target.current !== null) created!.seekTo(target.current, true);
                created!.playVideo();
              }
            },
            onStateChange: (e: { data: number }) => {
              if (!alive) return;
              readInfo();
              setPlaying(e.data === 1);
              if (e.data === 3) wait();
              else if (e.data !== -1) settle();
            },
            onError: (e: { data: number }) => {
              if (!alive) return;
              settle();
              setError(errorMessage(e.data));
              setRefused(true);
            },
            onAutoplayBlocked: () => {
              if (!alive) return;
              settle();
              setError("Touchez la vidéo pour lancer la musique.");
            },
          },
        });
      })
      .catch((e) => {
        if (!alive) return;
        clearTimeout(timer);
        setError(e.message);
        setStuck(true);
      });
    return () => {
      alive = false;
      clearTimeout(timer);
      created?.destroy?.();
      player.current = null;
      host.current?.replaceChildren();
    };
  }, [id, attempt]);

  useEffect(() => {
    if (!playing) return;
    setError("");
    const timer = setInterval(() => setTime(player.current?.getCurrentTime() ?? 0), 50);
    return () => clearInterval(timer);
  }, [playing]);

  const reload = () => {
    // Le script de YouTube n'est peut-être jamais arrivé.
    if (!window.YT?.Player) api = undefined;
    if (time) target.current = time;
    setError("");
    setRefused(false);
    setStuck(false);
    setPlaying(false);
    setAttempt(attempt + 1);
  };
  return { host, player, ready, playing, time, error, refused, stuck, reload, info };
}

/**
 * Arrête la vidéo à l'instant `limit`, s'il y en a un. Relancée depuis le lecteur une fois arrêtée, elle appelle
 * `onResume` au lieu de se remettre en pause sans explication. À appeler après un retour en arrière : la fonction rendue.
 */
export function useStopAt(yt: ReturnType<typeof useYouTube>, limit: number | null, onResume: () => void) {
  // Juste après un retour en arrière, `yt.time` donne encore l'ancienne position : on ne s'arrête qu'une fois lancé.
  const run = useRef<"seeking" | "on" | "stopping" | "stopped">("seeking");
  useEffect(() => {
    if (limit === null) run.current = "seeking";
    else if (!yt.playing) {
      if (run.current === "stopping") run.current = "stopped";
    } else if (yt.time < limit) run.current = "on";
    else if (run.current === "stopped") {
      run.current = "seeking";
      onResume();
    } else if (run.current !== "seeking") {
      run.current = "stopping";
      yt.player.current?.pauseVideo();
    }
  }, [yt.time, yt.playing, limit]);
  return () => {
    run.current = "seeking";
  };
}
