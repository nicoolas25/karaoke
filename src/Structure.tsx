import { MOMENTS, type Candidate, type Moment } from "./game";
import { analyse } from "./structure";
import type { Line } from "./text";

/** La chanson du début à la fin, une barre par ligne : les hautes peuvent tomber dans la partie manquante. */
export const Structure = ({ lines, places, moment }: { lines: Line[]; places: Candidate[]; moment: Moment }) => {
  const kinds = analyse(lines);
  const inGap = (i: number) => places.some((p) => p.line <= i && i <= p.last);
  const count = places.length;
  const known = places.filter((p) => p.known);
  const total = (list: Candidate[]) => list.reduce((sum, c) => sum + c.weight, 0);
  const share = Math.round((100 * total(known)) / total(places));
  const wasAsked = (i: number) => known.some((p) => p.line <= i && i <= p.last);
  const [from, to] = MOMENTS[moment];
  const moved = count > 0 && !places.some(({ line }) => line >= from * lines.length && line <= to * lines.length);
  return (
    <figure>
      <div className="structure" role="img" aria-label="La chanson, du début à la fin">
        {kinds.map(
          (kind, i) =>
            kind && <i key={i} className={`${kind} ${inGap(i) ? "possible" : ""} ${wasAsked(i) ? "asked" : ""}`} />,
        )}
      </div>
      <figcaption>
        <strong>
          {count > 1 && `Partie manquante : ${count} endroits possibles, en barres hautes`}
          {count === 1 && "Partie manquante : un seul endroit possible, en barre haute"}
        </strong>
        {moved && <span>Rien de nouveau à deviner à ce moment-là : la coupure se fera au plus près.</span>}
        <span className="legend">
          <span>
            <i className="couplet" /> Couplet
          </span>
          <span>
            <i className="refrain" /> Refrain
          </span>
          {kinds.includes("piege") && (
            <span>
              <i className="piege" /> Piège : refrain dont les mots changent
            </span>
          )}
          {known.length > 0 && (
            <span>
              <i className="asked" /> Déjà demandé dans l'émission ({share} % des tirages)
            </span>
          )}
        </span>
      </figcaption>
    </figure>
  );
};
