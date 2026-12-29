import { expect, test } from "vitest";
import { parseAsked, parseWiki } from "./wiki";

test("lit la section Paroles du wiki", () => {
  const page = `[[Liste|Retour]]
== Paroles ==
{{Texte complet}}{{Légende paroles}}
[[Fichier:x.png|vignette]]


'''Le chat danse'''<ref>Vu le 1er mai.</ref>

'''(Oh oui) sur le toit'''



(x 2)

''La lune dort''

Et rit (x 2)



'''[Instrumental]'''

==Dates de sortie==
#30 points : prise`;
  const chorus = ["La lune dort", "Et rit", "Et rit"];
  expect(parseWiki(page)).toEqual(["Le chat danse", "(Oh (oui sur le toit", ...chorus, ...chorus]);
});

test("page sans paroles", () => expect(parseWiki("==Vidéos==")).toEqual([]));

test("lit les passages demandés, sauf la même chanson", () => {
  const page = `==Trous==
=== Dernières paroles données lors de la même chanson ===
* '''Le chat''' [danse] sur le toit (01/02/2024)
=== 50 points ===
* L'été, sur le toit (01/02/2024) (03/04/2025 - Prime)
* À venir
==== 1000 € ====
*La lune (05/06/2023)
==Vidéos==
* x y (05/06/2023)`;
  expect(parseAsked(page)).toEqual(["l ete sur le toit", "la lune"]);
});
