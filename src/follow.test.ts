import { expect, test } from "vitest";
import { follow, plain, sounds } from "./follow";

const lines = ["Le chat dort sur la table", "La pluie tombe dans le jardin", "Demain nous irons au marché"];
const verdicts = (heard: string, over = true) => follow(lines, heard, over).map((f) => f.verdict);

test("deux orthographes du même son se valent", () => {
  const key = (s: string) => plain(s).map(sounds).join("");
  expect(key("chantaient")).toBe(key("chantait"));
  expect(key("des eaux")).toBe(key("des os"));
});

test("tout est juste malgré l'orthographe", () => {
  expect(verdicts("le chat dors sur la table la pluie tombe dans le jardin demain nous iront au marché")).toEqual([
    "bon",
    "bon",
    "bon",
  ]);
});

test("une ligne remplacée est un écart, une ligne muette ne l'est pas", () => {
  const rest = "demain nous irons au marché";
  expect(verdicts(`le chat dort sur la table mon frère chante une vieille chanson ${rest}`)[1]).toBe("écart");
  expect(verdicts(`le chat dort sur la table ${rest}`)).toEqual(["bon", "flou", "bon"]);
});

test("un mot changé est signalé seul", () => {
  const [, line] = follow(lines, "le chat dort sur la table la neige tombe dans le jardin demain nous irons au marché", true);
  expect(line.verdict).toBe("bon");
  expect(line.words.filter((w) => !w.sure).map((w) => w.text)).toEqual(["pluie"]);
});

test("en direct, la ligne en cours attend", () => {
  expect(verdicts("le chat dort sur la table la pluie", false)).toEqual(["bon", "attente", "attente"]);
});
