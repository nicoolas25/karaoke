import { useEffect, useRef, useState } from "react";
import { layoutOf, LAYOUTS, ZOOM, zoomTo, type Display, type Layout } from "./display";
import { canFill, type Tv } from "./tv";

type Props = { display: Display; onDisplay: (display: Display) => void };

/** Disposition et taille des paroles. */
export const DisplayChoices = ({ display, onDisplay }: Props) => (
  <>
    {(Object.keys(LAYOUTS) as Layout[]).map((layout) => (
      <button
        key={layout}
        aria-pressed={layout === layoutOf(display)}
        onClick={() => onDisplay({ ...display, layout })}
      >
        {LAYOUTS[layout][0]}
      </button>
    ))}
    <div className="zoom" role="group" aria-label="Taille des paroles">
      <button
        aria-label="Paroles plus petites"
        aria-disabled={display.zoom <= ZOOM.min}
        onClick={() => onDisplay(zoomTo(display, display.zoom - ZOOM.step))}
      >
        A−
      </button>
      <output>{display.zoom} %</output>
      <button
        aria-label="Paroles plus grandes"
        aria-disabled={display.zoom >= ZOOM.max}
        onClick={() => onDisplay(zoomTo(display, display.zoom + ZOOM.step))}
      >
        A+
      </button>
    </div>
  </>
);

/** Boutons du plein écran, dans la barre d'une chanson. */
export function TvButtons({ tv }: { tv: Tv }) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
    panel.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  if (!canFill()) return null;
  return (
    <>
      <button className="quiet" onClick={tv.toggle}>
        {tv.on ? "Quitter le plein écran" : "Plein écran"}
      </button>
      {tv.on && !open && (
        <button className="quiet" onClick={() => setOpen(true)}>
          Disposition
        </button>
      )}
      {tv.on && open && (
        <div className="display" ref={panel}>
          <DisplayChoices display={tv.display} onDisplay={tv.setDisplay} />
          <button className="main" onClick={() => setOpen(false)}>
            Fermer
          </button>
        </div>
      )}
    </>
  );
}
