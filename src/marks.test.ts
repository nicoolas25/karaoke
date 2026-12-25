import { expect, test } from "vitest";
import { addMark, locate, type Mark } from "./marks";

const record = (list: [rec: number, video: number][]) => {
  const marks: Mark[] = [];
  for (const [rec, video] of list) addMark(marks, { rec, video });
  return marks;
};

test("retrouve une ligne dans l'enregistrement, même après une pause", () => {
  // L'enregistrement démarre avec la vidéo à 2 s, puis la vidéo charge pendant 3 s.
  const marks = record([[0, 2], [5, 7.1], [10, 12], [13, 12], [20, 19]]); // prettier-ignore
  expect(marks).toEqual([
    { rec: 0, video: 2 },
    { rec: 13, video: 12 },
  ]);
  expect(locate(marks, 30, 4, 6)).toEqual([2, 4]);
  expect(locate(marks, 30, 14, 16)).toEqual([15, 17]);
  expect(locate(marks, 30, 40, 42)).toBeNull();
});

test("après un retour en arrière, garde le dernier essai", () => {
  const marks = record([[0, 0], [20, 20], [21, 10], [31, 20]]); // prettier-ignore
  expect(locate(marks, 31, 12, 14)).toEqual([23, 25]);
  expect(locate(marks, 31, 5, 7)).toEqual([5, 7]);
});
