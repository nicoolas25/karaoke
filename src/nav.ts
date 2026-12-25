import { useEffect, useRef, useState } from "react";
import { fromUrl, toUrl, type SongPage, type Target } from "./url";

export type Page = Target & { depth: number };

const read = (): Page =>
  location.search && history.state?.view
    ? history.state
    : { ...fromUrl(location.search), depth: history.state?.depth ?? 0 };
const rewrite = (page: Page) => history.replaceState(page, "", toUrl(page));

/** Écran affiché, tenu dans l'historique et l'adresse du navigateur : ses boutons « précédent » et « suivant » le changent. */
export function useNav() {
  const [page, setPage] = useState(read);
  const swap = useRef<Page>(undefined);

  useEffect(() => {
    const sync = () => {
      if (swap.current) rewrite(swap.current);
      swap.current = undefined;
      setPage(read());
    };
    addEventListener("popstate", sync);
    return () => removeEventListener("popstate", sync);
  }, []);

  const go = (target: Target) => {
    const next = { ...target, depth: page.depth + 1 };
    history.pushState(next, "", toUrl(next));
    setPage(next);
    scrollTo(0, 0);
  };
  const replace = (target: Target) => {
    tweak(target);
    scrollTo(0, 0);
  };
  /** Note un choix fait sur l'écran affiché, sans ajouter d'étape à l'historique. */
  const tweak = (target: Target) => {
    const next = { ...target, depth: page.depth };
    setPage(next);
    rewrite(next);
  };
  /** Remonte d'un niveau ; depuis une chanson, saute les tirages précédents. */
  const back = () => {
    const depth = page.view === "song" && !page.step ? page.origin : page.depth - 1;
    if (depth >= 0) history.go(depth - page.depth);
    // Adresse ouverte directement : rien derrière, on remplace l'écran.
    else if (page.view === "song" && page.step) replace({ ...page, step: undefined });
    else replace({ view: "home" });
  };
  /** Revient à la chanson `from`, en changeant sa vidéo. */
  const backWith = (from: SongPage, id: string) => {
    const depth = page.depth - (from.step && page.depth > 1 ? 2 : 1);
    const wanted = from.wanted && { ...from.wanted, duration: undefined };
    swap.current = { ...from, id, wanted, step: undefined, depth };
    history.go(depth - page.depth);
  };
  return { page, go, replace, tweak, back, backWith };
}
