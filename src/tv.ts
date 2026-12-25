import { useEffect, useState } from "react";
import { moveFocus } from "./arrows";
import { layoutOf, loadDisplay, saveDisplay, ZOOM, zoomTo, type Display } from "./display";

/** iPhone ne sait pas mettre une page en plein écran. */
export const canFill = () => document.fullscreenEnabled;

/** Télé, vidéoprojecteur ou ordinateur : les flèches y passent d'un bouton à l'autre, sur tous les écrans. */
const BIG = "(min-width: 900px) and (min-height: 521px)";

/** Mode télé : plein écran, en paysage, écran toujours allumé. Le bouton « retour » d'Android en sort aussi. */
export function useTv() {
  const [tv, setTv] = useState(!!document.fullscreenElement);
  const [display, setDisplay] = useState(loadDisplay);
  const changeDisplay = (next: Display) => {
    setDisplay(next);
    saveDisplay(next);
  };

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.layout = layoutOf(display);
    root.style.setProperty("--zoom", String(display.zoom / 100));
  }, [display]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      // Sur un téléphone hors plein écran, les flèches gardent leur rôle, sauf pour qui navigue déjà au clavier.
      const arrows = tv || matchMedia(BIG).matches;
      if ((arrows || document.activeElement?.matches("button:focus-visible")) && moveFocus(e.key)) e.preventDefault();
      // Les flèches ne changent plus la valeur d'une liste : Entrée l'ouvre.
      if (arrows && e.key === "Enter" && document.activeElement instanceof HTMLSelectElement) {
        e.preventDefault();
        document.activeElement.showPicker?.();
      }
      const typing = document.activeElement instanceof HTMLInputElement;
      if (tv && !typing && /^[-+=]$/.test(e.key))
        changeDisplay(zoomTo(display, display.zoom + (e.key === "-" ? -ZOOM.step : ZOOM.step)));
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [tv, display]);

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
  return { on: tv, toggle: () => void toggle().catch(() => {}), display, setDisplay: changeDisplay };
}

export type Tv = ReturnType<typeof useTv>;
