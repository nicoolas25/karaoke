import { expect, test } from "vitest";
import { spell, spoken, sungAfter } from "./fill";

/** Un mot toutes les demi-secondes. */
const heard = (text: string) => text.split(" ").map((w, i) => ({ text: ` ${w}`, t: i / 2 }));
const before = ["le", "chat", "dort", "sur", "la", "table"];
const after = (text: string, stop: number) => sungAfter(before, spoken(heard(text)), stop);

test("assemble les morceaux en mots", () => {
  const pieces = [" Bon", "jour", ".", " l’", "ami"].map((text, t) => ({ text, t }));
  expect(spoken(pieces)).toEqual([
    { text: "Bonjour.", t: 0 },
    { text: "l’", t: 3 },
    { text: "ami", t: 3 },
  ]);
});

test("écarte les mots d'avant le trou, même chantés après l'arrêt", () => {
  expect(after("le chat dort sur la table et il rêve", 3)).toEqual(["et", "il", "rêve"]);
  expect(after("le chat dort sur la table et il rêve", 2)).toEqual(["et", "il", "rêve"]);
});

test("se repère à l'arrêt quand le début est mal entendu", () => {
  expect(after("mais quoi et il rêve", 1)).toEqual(["et", "il", "rêve"]);
});

test("un mot répété de part et d'autre du trou est gardé", () => {
  expect(after("sur la table table ronde", 1.5)).toEqual(["table", "ronde"]);
});

test("garde le bon nombre de mots, sans corriger une erreur", () => {
  expect(spell(["je", "voulais", "de", "la", "pluie"], ["j'", "voulais", "d'", "la", "neige"])).toEqual([
    "j'",
    "voulais",
    "d'",
    "la",
    "pluie",
  ]);
  expect(spell(["un", "deux", "trois"], ["quatre", "cinq"])).toEqual(["un", "deux"]);
});

test("une élision entendue compte pour un mot", () => {
  expect(after("le chat dort sur la table l'ami s'amuse", 3)).toEqual(["l'", "ami", "s'", "amuse"]);
});

test("reprend l'orthographe des paroles si le mot se prononce pareil", () => {
  expect(spell(["chanter", "parle", "les"], ["chanté", "parlent", "le"])).toEqual(["chanté", "parlent", "les"]);
});
