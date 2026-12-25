import { expect, test } from "vitest";
import { candidates } from "./game";
import { changedIn, reset, readRules, RULES, summary, type Rules } from "./rules";

const poem = `Le vent se lève sur la colline
Un berger compte ses moutons blancs
La rivière emporte mon vieux chapeau
Personne ne sait où il ira
Un renard dort sous le grand chêne
Un renard dort sous le grand chêne
Mon voisin répare une horloge
La la la la la`
  .split("\n")
  .map((text, i) => ({ t: 10 + 4 * i, text }));
const asked = ["emporte mon vieux"];
const places = (size: number, rules: Partial<Rules>) =>
  candidates(poem, size, "Au hasard", "tous", { asked, rules: { ...RULES, ...rules } });

test("des valeurs enregistrées non valables sont ignorées", () => {
  expect(readRules({ breath: 99, heard: "x", lineEnd: false, inconnu: 1 })).toEqual({ ...RULES, lineEnd: false });
});

test("chaque règle change les endroits possibles", () => {
  const share = (rules: Partial<Rules>) => {
    const all = places(3, rules);
    const sum = (list: typeof all) => list.reduce((s, c) => s + c.weight, 0);
    return sum(all.filter((c) => c.known)) / sum(all);
  };
  expect(share({ askedShare: 80 })).toBeCloseTo(0.8);
  expect(share({ askedShare: 100 })).toBe(1);
  expect(places(3, { askedShare: 0 }).some((c) => c.known)).toBe(false);
  expect(places(4, {}).some((c) => c.known)).toBe(false);
  expect(places(4, { askedMargin: 1 }).some((c) => c.known && c.words.length === 3)).toBe(true);
  expect(places(3, { heard: 100 }).some((c) => c.line === 5)).toBe(true);
  expect(places(3, { heard: 0 }).every((c) => c.heard === 0)).toBe(true);
  expect(places(3, { lineEnd: false }).length).toBeGreaterThan(places(3, {}).length);
  expect(places(6, { lineStart: true, askedShare: 0 }).every((c) => c.from === 0)).toBe(true);
  expect(places(3, { skipped: 0 }).some((c) => c.line === 0)).toBe(true);
  expect(places(3, { fillers: true, heard: 100 }).some((c) => c.line === 7)).toBe(true);
  expect(places(3, { endWeight: 0, endZone: 50 }).every((c) => c.known || c.line < 4)).toBe(true);
  expect(
    places(3, { oneLine: 1, breath: 1, startWeight: 100, endWeight: 100, askedShare: 0 }).every((c) => c.weight === 1),
  ).toBe(true);
});

test("le résumé suit les règles", () => {
  expect(summary(RULES).join(" ")).toContain("50 % des tirages");
  expect(summary({ ...RULES, heard: 0 }).join(" ")).toContain("Tous les mots doivent être nouveaux");
});

test("remettre une page à zéro ne touche pas les autres", () => {
  const own = { ...RULES, heard: 0, intro: 60 };
  const next = reset("coupure", own);
  expect(next).toEqual({ ...RULES, intro: 60 });
  expect(changedIn("deroulement", next)).toEqual(["intro"]);
});
