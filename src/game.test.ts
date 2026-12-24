import { expect, test } from "vitest";
import { check, parseLrc, pickGap } from "./game";
import { analyse, isFiller } from "./structure";
import { cleanTitle } from "./lyrics";
import { videoId } from "./youtube";

test("parseLrc trie, gère les horodatages multiples et l'offset", () => {
  expect(parseLrc("[ar:X]\n[offset:500]\n[00:10.50][00:02.00]Le chat dort\n[00:05.00]")).toEqual([
    { t: 1.5, text: "Le chat dort" },
    { t: 4.5, text: "" },
    { t: 10, text: "Le chat dort" },
  ]);
});

test("pickGap donne toujours le bon nombre de mots", () => {
  const lines = parseLrc(Array.from({ length: 20 }, (_, i) => `[00:${10 + i}.00]Le chat numéro ${i} dort`).join("\n"));
  for (let r = 0; r < 1; r += 0.05) {
    const gap = pickGap(lines, 9, "Milieu", "tous", () => r)!;
    expect(gap.words).toHaveLength(9);
    expect(gap.spans).toBe(2);
    expect(gap.line).toBeGreaterThanOrEqual(7);
    expect(gap.line).toBeLessThan(14);
  }
  expect(pickGap([], 2, "Fin")).toBeNull();
});

const song = `Le vent se lève sur la colline
Un berger compte ses moutons
Danse danse petit lutin vert
Sous la pluie du mois de mai
La rivière emporte un chapeau
Personne ne sait où il va
Danse danse petit lutin vert
Sous la neige du mois de mai
Tourne encore jusqu'au matin
La la la la la`
  .split("\n")
  .map((text, t) => ({ t, text }));

test("analyse repère le refrain et la variante", () => {
  const [c, r] = ["couplet", "refrain"];
  expect(analyse(song)).toEqual([c, c, r, r, c, c, r, "piege", c, c]);
  expect(pickGap(song, 3, "Au hasard", "piege")!.words).toEqual(["Sous", "la", "neige"]);
  expect([2, 6]).toContain(pickGap(song, 3, "Au hasard", "refrain", () => 0)!.line);
});

test("les onomatopées ne sont jamais à deviner", () => {
  expect(isFiller(["La", "la", "la"])).toBe(true);
  expect(isFiller(["Danse", "danse", "danse", "danse"])).toBe(true);
  expect(isFiller(["la", "pluie"])).toBe(false);
  for (let r = 0; r < 1; r += 0.05) expect(pickGap(song, 3, "Fin", "tous", () => r)!.line).not.toBe(9);
});

test("check ignore accents, casse et apostrophes", () => {
  expect(check(["L’été,", "cœur"], ["l'ete", "Coeur"])).toEqual([true, true]);
  expect(check(["un", "deux"], ["un"])).toEqual([true, false]);
});

test("cleanTitle et videoId", () => {
  expect(cleanTitle("Artiste - Ma Chanson (Clip Officiel) [HD]")).toBe("Artiste Ma Chanson");
  expect(videoId("https://youtu.be/abcdefghijk?si=x")).toBe("abcdefghijk");
  expect(videoId("https://m.youtube.com/watch?app=desktop&v=abcdefghijk")).toBe("abcdefghijk");
  expect(videoId("bonjour")).toBeNull();
});
