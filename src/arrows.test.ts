import { expect, test } from "vitest";
import { nearest } from "./arrows";

const box = (left: number, top: number, width = 100, height = 40) =>
  ({ left, top, right: left + width, bottom: top + height }) as DOMRect;
const list = [
  { id: "gauche", box: box(0, 100) },
  { id: "droite", box: box(200, 100) },
  { id: "bas", box: box(0, 200, 300) },
  { id: "loin", box: box(0, 900) },
];

test("les flèches vont au bouton le plus proche dans la bonne direction", () => {
  expect(nearest(box(0, 0), list, "ArrowDown")?.id).toBe("gauche");
  expect(nearest(box(200, 0), list, "ArrowDown")?.id).toBe("droite");
  expect(nearest(box(200, 100), list, "ArrowLeft")?.id).toBe("gauche");
  expect(nearest(box(0, 200, 300), list, "ArrowUp")?.id).toMatch(/gauche|droite/);
  expect(nearest(box(0, 0), list, "ArrowUp")).toBeUndefined();
});
