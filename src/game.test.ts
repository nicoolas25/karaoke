import { expect, test } from "vitest";
import { candidates, check, parseLrc, pickGap, readAnswer, withInitials } from "./game";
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

const poem = `Le vent se lève sur la colline
Un berger compte ses moutons blancs
La rivière emporte mon vieux chapeau
Personne ne sait où il ira
Un renard dort sous le grand chêne
La neige couvre déjà le toit
Mon voisin répare une horloge
Demain nous partirons vers la mer`
  .split("\n")
  .map((text, i) => ({ t: 10 + 4 * i, text }));
const draws = Array.from({ length: 20 }, (_, i) => i / 20);

test("pickGap donne le bon nombre de mots et finit avec une ligne", () => {
  for (const size of [1, 4, 9])
    for (const r of draws) {
      const gap = pickGap(poem, size, "Milieu", "tous", { random: () => r })!;
      expect(gap.words).toHaveLength(size);
      expect(poem[gap.line + gap.spans - 1].text.endsWith(gap.words.join(" ").split(" ").at(-1)!)).toBe(true);
      expect(gap.line).toBeGreaterThanOrEqual(2);
      expect(gap.line).toBeLessThan(6);
      expect(gap.t).toBeGreaterThanOrEqual(poem[gap.line].t);
      expect(gap.t).toBeLessThan(poem[gap.line].t + 4);
    }
  expect(pickGap([], 2, "Fin")).toBeNull();
});

test("candidates annonce les endroits où pickGap peut couper", () => {
  const places = candidates(poem, 4, "Milieu").map((c) => c.line);
  for (const r of draws) expect(places).toContain(pickGap(poem, 4, "Milieu", "tous", { random: () => r })!.line);
});

test("un tirage sur deux tombe sur un passage de l'émission, sans exclure les autres endroits", () => {
  const asked = ["emporte mon vieux", "rien a voir"];
  const gaps = draws.map((r) => pickGap(poem, 3, "Au hasard", "tous", { asked, random: () => r })!);
  const known = gaps.filter((g) => g.asked);
  expect(known).toHaveLength(draws.length / 2);
  expect(known[0]).toMatchObject({ words: ["emporte", "mon", "vieux"], line: 2, from: 2, spans: 1 });
  const all = (options = {}) => candidates(poem, 3, "Au hasard", "tous", options).length;
  expect(all({ asked })).toBe(all() + 1);
  // Une fois joué, il ne revient pas.
  expect(candidates(poem, 3, "Au hasard", "tous", { asked, played: new Set([2]) }).some((c) => c.known)).toBe(false);
});

test("jamais de paroles déjà chantées", () => {
  const twice = [...poem, ...poem.map((l) => ({ ...l, t: l.t + 40 }))];
  for (const r of draws) {
    // Rien de neuf à la fin : on prend au plus près.
    const gap = pickGap(twice, 4, "Fin", "tous", { random: () => r })!;
    expect(gap.line).toBeLessThan(8);
    expect(gap.line).toBeGreaterThan(5);
  }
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
  expect(pickGap(song, 4, "Au hasard", "piege")).toBeNull();
  expect([2, 3]).toContain(pickGap(song, 5, "Au hasard", "refrain")!.line);
});

test("les onomatopées ne sont jamais à deviner", () => {
  expect(isFiller(["La", "la", "la"])).toBe(true);
  expect(isFiller(["Danse", "danse", "danse", "danse"])).toBe(true);
  expect(isFiller(["la", "pluie"])).toBe(false);
  for (const r of draws) expect(pickGap(song, 3, "Fin", "tous", { random: () => r })!.line).not.toBe(9);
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

test("la coupure compte les élisions, et ne tombe jamais juste après l'une d'elles", () => {
  const lines = ["Le vent se lève", "Un berger", "Une rivière", "Demain tu t'amuses et tu ris", "Le soir"].map(
    (text, i) => ({ t: i * 5, text }),
  );
  const found = (size: number) => candidates(lines, size, "Au hasard").filter((c) => c.line === 3 && c.last === 3);
  expect(found(4)).toEqual([]);
  expect(found(5)[0].words).toEqual(["t'", "amuses", "et", "tu", "ris"]);
  // Passage de l'émission enregistré avec l'ancien compte des mots.
  expect(candidates(lines, 5, "Au hasard", "tous", { asked: ["tamuses et tu ris"] }).some((c) => c.known)).toBe(true);
});

const texts = (answer: string, expected: string[]) => readAnswer(answer, expected).map((w) => w.text);

test("une réponse sans apostrophe reste acceptée", () => {
  const expected = ["je", "m'", "amuse"];
  for (const answer of ["je m'amuse", "je mamuse", "Je m amuse", "je me amuse"])
    expect(check(expected, texts(answer, expected))).toEqual([true, true, true]);
  expect(texts("je tamuse", expected)).toEqual(["je", "tamuse"]);
});

test("les initiales gardent les bons mots et écartent les autres", () => {
  const expected = ["sous", "la", "pluie", "du", "matin"];
  const ask = (answer: string) => withInitials(answer.split(" "), expected);
  expect(ask("sous la neige du matin")).toEqual({ kept: ["sous", "la", "p…", "du", "matin"], out: { 2: "neige" } });
  // Un mot oublié, puis un mot en trop.
  expect(ask("sous pluie du matin")).toEqual({ kept: ["sous", "l…", "pluie", "du", "matin"], out: {} });
  expect(ask("sous toute la pluie du matin")).toEqual({ kept: expected, out: { 1: "toute" } });
  expect(ask("avec")).toEqual({ kept: [], out: { 0: "avec" } });
  expect(ask("un vent froid")).toEqual({ kept: [], out: { 0: "un", 1: "vent", 2: "froid" } });
  expect(withInitials([], expected)).toEqual({ kept: [], out: {} });
});

test("une initiale n'est pas une réponse, et s'efface devant le mot écrit", () => {
  const expected = ["il", "s'", "amuse", "bien"];
  expect(check(expected, ["il", "s…", "a…", "bien"])).toEqual([true, false, false, true]);
  expect(texts("il s'amuse a… bien", expected)).toEqual(expected);
});
