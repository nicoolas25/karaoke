import { expect, test } from "vitest";
import { zoomFor } from "./phone";

test("agrandit seulement si la page est plus large que l'écran", () => {
  expect(zoomFor(412, 412)).toBe(1);
  expect(zoomFor(300, 412)).toBe(1);
  expect(zoomFor(980, 392)).toBe(2.5);
});
