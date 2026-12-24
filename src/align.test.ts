import { expect, test } from "vitest";
import { align } from "./align";

const synced = [
  { t: 1, text: "" },
  { t: 2, text: "Le vieux chat gris danse sur le toit" },
  { t: 5, text: "J' ai vu la lune, écouter son pas" },
  { t: 8, text: "Oh oh oh, na na na" },
  { t: 11, text: "Un poisson rouge compte les étoiles" },
];

test("pose le texte de l'émission sur les temps, même découpé autrement", () => {
  const lines = align(synced, [
    "Le vieux chat noir danse sur le toit J'ai vu la lune",
    "Écouter tout son pas",
    "Et le poisson rouge compte les étoiles",
  ])!;
  expect(lines.map((l) => l.t)).toEqual([1, 2, 5, 8, 11]);
  expect(lines[1]).toEqual({ t: 2, text: "Le vieux chat noir danse sur le toit", diff: [3], lrc: synced[1].text });
  expect(lines[2]).toMatchObject({ text: "J'ai vu la lune Écouter tout son pas", diff: [5] });
  expect(lines[3]).toEqual(synced[3]);
  expect(lines[4]).toMatchObject({ text: "Et le poisson rouge compte les étoiles", diff: [0, 1] });
});

test("ne signale ni casse, ni accents, ni ponctuation", () => {
  const lines = align(
    synced,
    synced.map((l) =>
      l.text
        .toUpperCase()
        .normalize("NFD")
        .replace(/[,\u0300-\u036f]/g, ""),
    ),
  )!;
  expect(lines.every((l) => !l.diff && !l.lrc)).toBe(true);
});

test("signale un mot absent du texte de l'émission", () => {
  const lines = align(
    synced,
    synced.map((l) => l.text.replace("vieux ", "")),
  )!;
  expect(lines[1]).toMatchObject({ diff: [], lrc: synced[1].text });
});

test("refuse un autre texte", () => {
  expect(align(synced, ["Rien à voir avec tout cela", "vraiment pas"])).toBeNull();
});

test("les élisions ne sont pas des différences", () => {
  const lines = align(
    [{ t: 1, text: "Demain je me ferai un thé que je bois" }],
    ["Demain j'me f'rai un thé qu'je bois"],
  )!;
  expect(lines[0]).toEqual({ t: 1, text: "Demain j'me f'rai un thé qu'je bois" });
});

test("un mot facultatif que le disque ne chante pas est omis", () => {
  const lines = align(
    synced,
    synced.map((l) => `${l.text} (oh (là`),
  )!;
  expect(lines[1]).toEqual(synced[1]);
});
