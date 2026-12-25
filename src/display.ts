export type Layout = "video" | "small" | "text";

/** Réglage du plein écran. Sans disposition choisie, elle dépend de la taille de l'écran. */
export type Display = { layout?: Layout; zoom: number };

export const DISPLAY: Display = { zoom: 100 };
export const ZOOM = { min: 50, max: 150, step: 10 };

export const LAYOUTS: Record<Layout, [name: string, help: string]> = {
  video: ["Grande vidéo", "La vidéo en grand, les paroles dessous. Pour une télé ou un vidéoprojecteur."],
  small: ["Paroles au milieu", "Des paroles de taille moyenne, centrées, et une petite vidéo dessous."],
  text: ["Paroles géantes", "Les paroles remplissent l'écran. Pour un téléphone."],
};

/** Un téléphone fait moins de 500 px sur son petit côté. */
export const layoutOf = ({ layout }: Display): Layout =>
  layout ?? (Math.min(screen.width, screen.height) >= 500 ? "video" : "text");

export const isSet = (d: Display) => d.layout !== undefined || d.zoom !== DISPLAY.zoom;

export const zoomTo = (display: Display, zoom: number): Display => ({
  ...display,
  zoom: Math.min(ZOOM.max, Math.max(ZOOM.min, zoom)),
});

/** Ne garde que des valeurs permises. */
export function readDisplay(value: any): Display {
  const layout = String(value?.layout) in LAYOUTS ? (value.layout as Layout) : undefined;
  const zoom = Number.isFinite(value?.zoom) ? value.zoom : DISPLAY.zoom;
  return zoomTo(layout ? { layout, zoom } : { zoom }, zoom);
}

const KEY = "affichage";

export function loadDisplay(): Display {
  try {
    return readDisplay(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return DISPLAY;
  }
}
export const saveDisplay = (display: Display) =>
  isSet(display) ? localStorage.setItem(KEY, JSON.stringify(display)) : localStorage.removeItem(KEY);
