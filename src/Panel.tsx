import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon } from "./icons";

/** Choix ouverts dans la barre d'une chanson, dont ils prennent la place. */
export function Panel({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const first =
      panel.current?.querySelector<HTMLElement>("[aria-pressed=true]") ?? panel.current?.querySelector("button");
    first?.focus();
    panel.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div className="display" ref={panel}>
      {children}
      <button className="main" onClick={onClose}>
        <CloseIcon /> Fermer
      </button>
    </div>
  );
}
