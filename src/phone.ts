const LARGEST = 900;

/** Agrandissement voulu quand le navigateur fait comme si l'écran était plus large (« Version pour ordinateur »). */
export const zoomFor = (page: number, screen: number) => (page > screen * 1.1 ? page / screen : 1);

/**
 * Pose la classe `phone` sur la page. La largeur seule ne suffit pas : couché, déplié ou en
 * « Version pour ordinateur », un téléphone annonce une page large.
 */
export function watchPhone() {
  const root = document.documentElement;
  const update = () => {
    const touch = matchMedia("(pointer: coarse)").matches && navigator.maxTouchPoints > 0;
    const sides = [screen.width, screen.height].sort((a, b) => a - b);
    const handheld = touch && sides[0] <= LARGEST;
    root.classList.toggle("phone", handheld || matchMedia("(max-width: 700px)").matches);
    root.style.setProperty("--z", "1"); // la largeur se mesure sans agrandissement
    const lying = screen.orientation?.type.startsWith("landscape");
    if (handheld && screen.orientation)
      root.style.setProperty("--z", zoomFor(root.clientWidth, sides[lying ? 1 : 0]).toFixed(3));
  };
  update();
  addEventListener("resize", update);
  screen.orientation?.addEventListener("change", update);
}
