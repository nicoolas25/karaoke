import { expect, test } from "vitest";
import { parseWiki } from "./wiki";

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
