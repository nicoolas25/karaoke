import { useEffect, useRef, useState } from "react";
import type { Wanted } from "./lyrics";

export type Step = "edit" | "play" | "whole";
type SongPage = {
  view: "song";
  id: string;
  wanted?: Wanted;
  /** Tirée au hasard : on peut en tirer une autre. */
  drawn?: boolean;
  /** Profondeur de la page d'où l'on vient (accueil ou liste). */
  origin: number;
  step?: Step;
};
type Target = { view: "home" } | { view: "list" } | { view: "find"; song: Wanted; from?: SongPage & Depth } | SongPage;
type Depth = { depth: number };
export type Page = Target & Depth;

const read = (): Page => (history.state?.view ? history.state : { view: "home", depth: 0 });

/** Écran affiché, tenu dans l'historique du navigateur : ses boutons « précédent » et « suivant » le changent. */
export function useNav() {
  const [page, setPage] = useState(read);
  const swap = useRef<Page>(undefined);

  useEffect(() => {
    const sync = () => {
      if (swap.current) history.replaceState(swap.current, "");
      swap.current = undefined;
      setPage(read());
    };
    addEventListener("popstate", sync);
    return () => removeEventListener("popstate", sync);
  }, []);

  const go = (target: Target) => {
    history.pushState({ ...target, depth: page.depth + 1 }, "");
    setPage(read());
    scrollTo(0, 0);
  };
  const replace = (target: Target) => {
    history.replaceState({ ...target, depth: page.depth }, "");
    setPage(read());
    scrollTo(0, 0);
  };
  /** Remonte d'un niveau ; depuis une chanson, saute les tirages précédents. */
  const back = () => history.go((page.view === "song" && !page.step ? page.origin : page.depth - 1) - page.depth);
  /** Revient à la chanson `from` en changeant sa vidéo. */
  const backWith = (from: SongPage & Depth, id: string) => {
    const depth = from.step ? from.depth - 1 : from.depth;
    swap.current = {
      ...from,
      id,
      wanted: from.wanted && { ...from.wanted, duration: undefined },
      step: undefined,
      depth,
    };
    history.go(depth - page.depth);
  };
  return { page, go, replace, back, backWith };
}
