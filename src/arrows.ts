const FOCUSABLE = "button, a[href], input, select, summary";
type Side = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

/** Élément le plus proche de `from` dans la direction de la flèche. */
export function nearest<T extends { box: DOMRect }>(from: DOMRect, list: T[], side: Side): T | undefined {
  const upright = side === "ArrowUp" || side === "ArrowDown";
  const score = ({ box }: T) => {
    const ahead = {
      ArrowUp: from.top - box.bottom,
      ArrowDown: box.top - from.bottom,
      ArrowLeft: from.left - box.right,
      ArrowRight: box.left - from.right,
    }[side];
    if (ahead < -4) return Infinity;
    // Écart de côté : nul quand les deux éléments se font face.
    const aside = upright
      ? Math.max(0, box.left - from.right, from.left - box.right)
      : Math.max(0, box.top - from.bottom, from.top - box.bottom);
    const drift = upright
      ? box.left + box.right - from.left - from.right
      : box.top + box.bottom - from.top - from.bottom;
    return ahead + 3 * aside + Math.abs(drift) / 20;
  };
  const best = list.map((item) => ({ item, score: score(item) })).sort((a, b) => a.score - b.score)[0];
  return best && best.score < Infinity ? best.item : undefined;
}

/** Les flèches d'une télécommande ou d'un clavier passent d'un bouton à l'autre. Rend vrai si la touche a servi. */
export function moveFocus(key: string): boolean {
  if (!/^Arrow(Up|Down|Left|Right)$/.test(key)) return false;
  const side = key as Side;
  const active = document.activeElement;
  const sideways = side === "ArrowLeft" || side === "ArrowRight";
  // Dans un champ, gauche et droite déplacent le curseur.
  if (active instanceof HTMLInputElement && active.type !== "checkbox" && sideways) return false;

  const list = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)]
    .filter((el) => el !== active && !el.matches(":disabled") && el.getClientRects().length)
    .map((el) => ({ el, box: el.getBoundingClientRect() }));
  // Le bouton qui avait le focus a pu disparaître avec son écran.
  const lost = !active?.getClientRects().length || active === document.body;
  const next = lost
    ? (list.find(({ el }) => el.matches("main .main")) ?? list.find(({ el }) => el.matches("main *")) ?? list[0])
    : // La barre d'onglets, toujours visible, ne passe qu'après le contenu de la page.
      (!active.closest(".tabbar") &&
        nearest(
          active.getBoundingClientRect(),
          list.filter(({ el }) => !el.closest(".tabbar")),
          side,
        )) ||
      nearest(active.getBoundingClientRect(), list, side);
  if (!next) return false;
  next.el.focus({ preventScroll: true });
  next.el.scrollIntoView({ block: "center" });
  return true;
}
