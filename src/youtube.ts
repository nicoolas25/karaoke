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

/** Lecteur YouTube ; `time` est rafraîchi en continu pendant la lecture. */
export function useYouTube(id: string) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [error, setError] = useState("");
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
    host.current!.append(el);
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
              player.current = created!;
              readInfo();
              setReady(true);
            },
            onStateChange: (e: { data: number }) => {
              if (!alive) return;
              readInfo();
              setPlaying(e.data === 1);
            },
            onError: (e: { data: number }) => alive && setError(errorMessage(e.data)),
            onAutoplayBlocked: () => alive && setError("Touchez la vidéo pour lancer la musique."),
          },
        });
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
      created?.destroy?.();
      player.current = null;
      host.current?.replaceChildren();
    };
  }, [id]);

  useEffect(() => {
    if (!playing) return;
    setError("");
    const timer = setInterval(() => setTime(player.current?.getCurrentTime() ?? 0), 50);
    return () => clearInterval(timer);
  }, [playing]);

  return { host, player, ready, playing, time, error, info };
}
