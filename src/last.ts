import { fromUrl, SETTINGS, toUrl, type Settings } from "./url";

const KEY = "partie";
const page = { view: "song", id: "-".repeat(11), origin: 0 } as const;

/** Choix de la dernière partie, repris pour la chanson suivante. Même format que l'adresse, qui écarte les valeurs inconnues. */
export const loadLast = (): Settings => {
  const found = fromUrl(localStorage.getItem(KEY) ?? "");
  return found.view === "song" ? found.settings : SETTINGS;
};
export const saveLast = (settings: Settings) => localStorage.setItem(KEY, toUrl({ ...page, settings }));
