import { expect, test } from "vitest";
import { joinWords, sameWord, toWords } from "./text";

test("compte les mots comme l'émission : l'apostrophe sépare, pas le trait d'union", () => {
  expect(toWords("Il s'amuse, qu’il j't'attend")).toEqual(["Il", "s'", "amuse,", "qu’", "il", "j'", "t'", "attend"]);
  expect(toWords("(c'qu'on jusqu'à lorsqu'elle")).toEqual(["(c'", "qu'", "on", "jusqu'", "à", "lorsqu'", "elle"]);
  expect(toWords("peut-être ! là-bas")).toEqual(["peut-être", "là-bas"]);
});

test("certains mots gardent leur apostrophe", () => {
  const whole = "aujourd'hui quelqu'un p'tit s'rai s'ra d'jà rock'n'roll chef-d'œuvre let's chantin' j'";
  expect(toWords(whole)).toEqual(whole.split(" "));
  expect(toWords("s'ramène")).toEqual(["s'", "ramène"]);
});

test("réunit les mots sans espace après une élision", () => {
  for (const text of ["il s'amuse aujourd'hui", "j't'attends", "chantin' ici"])
    expect(joinWords(toWords(text))).toBe(text);
});

test("« je » vaut « j' », pas « ma » pour « m' »", () => {
  expect(sameWord("j'", "je") && sameWord("que", "qu'") && sameWord("l'", "la")).toBe(true);
  expect(sameWord("m'", "ma") || sameWord("j'", "tu")).toBe(false);
});
