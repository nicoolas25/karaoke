import type { CSSProperties } from "react";
import { DISPLAY, isSet, layoutOf, LAYOUTS } from "./display";
import { BackIcon, ExitFullIcon, FullIcon, UndoIcon } from "./icons";
import { canFill, type Tv } from "./tv";
import { DisplayChoices } from "./TvControls";

/** Réglage du plein écran, avec un aperçu. */
export function DisplayPage({ tv, onBack }: { tv: Tv; onBack: () => void }) {
  const { display, setDisplay } = tv;
  const layout = layoutOf(display);
  return (
    <main className="home">
      <nav>
        <button className="quiet" onClick={onBack}>
          <BackIcon /> Retour
        </button>
      </nav>
      <h2>Disposition en plein écran</h2>
      <div className="display">
        <DisplayChoices display={display} onDisplay={setDisplay} />
      </div>
      <p>{LAYOUTS[layout][1]}</p>
      <div className="mini" data-layout={layout} style={{ "--zoom": display.zoom / 100 } as CSSProperties} aria-hidden>
        <i>Vidéo</i>
        <div className="bars">
          <p className="bar now">La musique s'arrête, les paroles aussi</p>
          <p className="bar next">À vous de trouver la suite</p>
        </div>
      </div>
      {canFill() ? (
        <button className="main" onClick={tv.toggle}>
          {tv.on ? <ExitFullIcon /> : <FullIcon />} {tv.on ? "Quitter le plein écran" : "Passer en plein écran"}
        </button>
      ) : (
        <p>Ce navigateur ne permet pas le plein écran.</p>
      )}
      {isSet(display) && (
        <button onClick={() => setDisplay(DISPLAY)}>
          <UndoIcon /> Revenir au réglage d'origine
        </button>
      )}
      <small>
        Pendant une chanson, ces réglages sont dans « Disposition ». En plein écran, les flèches de la télécommande ou
        du clavier passent d'un bouton à l'autre, et les touches + et − changent la taille des paroles.
      </small>
    </main>
  );
}
