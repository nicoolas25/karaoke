import { expect, test } from "vitest";
import { check, parseLrc, pickGap } from "./game";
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
    const gap = pickGap(lines, 9, "Milieu", () => r)!;
    expect(gap.words).toHaveLength(9);
    expect(gap.spans).toBe(2);
    expect(gap.line).toBeGreaterThanOrEqual(7);
    expect(gap.line).toBeLessThan(14);
  }
  expect(pickGap([], 2, "Fin")).toBeNull();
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
