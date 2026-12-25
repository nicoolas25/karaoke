import { useEffect, useState } from "react";

const builtOf = (doc: Document) => doc.querySelector<HTMLMetaElement>('meta[name="built"]')?.content ?? "";

/** Vrai quand le site en ligne est plus récent que la page ouverte ; vérifié à chaque retour sur l'app. */
export function useUpdate() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const html = await fetch(location.pathname, { cache: "no-store" }).then((r) => (r.ok ? r.text() : ""));
      if (builtOf(new DOMParser().parseFromString(html, "text/html")) > builtOf(document)) setReady(true);
    };
    const quiet = () => void check().catch(() => {});
    quiet();
    const timer = setInterval(quiet, 10 * 60_000);
    document.addEventListener("visibilitychange", quiet);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", quiet);
    };
  }, []);
  return ready;
}
