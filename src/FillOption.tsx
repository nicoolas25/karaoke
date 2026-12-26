import { useEffect, useState, type ReactNode } from "react";
import { DownloadIcon } from "./icons";
import { canListen, saveWantsListen, useListen, wantsListen, type Ear } from "./listen";

/** Option « Remplir les mots avec ma voix » : le choix est gardé, et l'écoute déjà téléchargée se prépare toute seule. */
export function useFill() {
  const ear = useListen();
  const [on, setOn] = useState(() => wantsListen("remplir"));
  useEffect(() => {
    if (on && ear.kept) ear.load();
  }, [on, ear.kept]);
  const change = (on: boolean) => {
    setOn(on);
    saveWantsListen("remplir", on);
  };
  return { ear, on, change, active: on && (ear.state === "ready" || ear.state === "loading") ? ear : undefined };
}
export type Fill = ReturnType<typeof useFill>;

/** Garde l'écoute prête du tableau du match à la chanson, sans redessiner toute l'app à chaque mot entendu. */
export const WithFill = ({ children }: { children: (fill: Fill) => ReactNode }) => children(useFill());

export const FillSwitch = ({ fill, label }: { fill: Fill; label: string }) =>
  canListen() && (
    <label className="check">
      <input type="checkbox" checked={fill.on} onChange={(e) => fill.change(e.target.checked)} />
      {label}
    </label>
  );

export const FillOption = ({ fill, label }: { fill: Fill; label: string }) =>
  canListen() && (
    <>
      <FillSwitch fill={fill} label={label} />
      {fill.on && <EarState ear={fill.ear} />}
    </>
  );

/** Où en est la reconnaissance vocale, et de quoi la télécharger. */
export function EarState({ ear }: { ear: Ear }) {
  if (ear.state === "off" && !ear.kept)
    return (
      <button type="button" onClick={ear.load}>
        <DownloadIcon /> Télécharger l'écoute (86 Mo, une fois)
      </button>
    );
  if (ear.state === "failed") return <p className="error">L'écoute n'a pas pu démarrer.</p>;
  if (ear.state === "ready")
    return (
      <p>
        Le site écoute autour de la coupure et écrit ce que vous chantez. Vous corrigez avant de valider. Votre voix
        reste sur cet appareil. Reconnaissance vocale : <a href="https://huggingface.co/Banafo/Kroko-ASR">Kroko ASR</a>{" "}
        (CC BY-SA).
      </p>
    );
  const busy = ear.progress > 0 && ear.progress < 0.99;
  return (
    <p role="status">{busy ? `Téléchargement : ${Math.round(ear.progress * 100)} %` : "Préparation de l'écoute…"}</p>
  );
}
