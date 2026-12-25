import { useEffect, useState } from "react";

/** iPhone ne sait pas mettre une page en plein écran. */
export const canFill = () => document.fullscreenEnabled;

/** Mode télé : plein écran, en paysage, écran toujours allumé. Le bouton « retour » d'Android en sort aussi. */
export function useTv() {
  const [tv, setTv] = useState(!!document.fullscreenElement);

  useEffect(() => {
    const sync = () => setTv(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("tv", tv);
    if (!tv) return;
    scrollTo(0, 0);
    let lock: WakeLockSentinel | undefined;
    let alive = true;
    // Le navigateur relâche l'écran quand on change d'application : on le redemande au retour.
    const wake = async () => {
      if (document.visibilityState !== "visible") return;
      const next = await navigator.wakeLock?.request("screen").catch(() => undefined);
      if (alive) lock = next;
      else next?.release();
    };
    wake();
    document.addEventListener("visibilitychange", wake);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", wake);
      lock?.release();
    };
  }, [tv]);

  const toggle = async () => {
    if (document.fullscreenElement) return document.exitFullscreen();
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    // Absent des types de TypeScript ; refusé sur ordinateur, où il ne sert à rien.
    const orientation = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> };
    await orientation.lock?.("landscape").catch(() => {});
  };
  return { tv, toggle: () => void toggle().catch(() => {}) };
}
