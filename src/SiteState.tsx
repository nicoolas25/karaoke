import { useEffect, useState } from "react";
import { loadEntries, type Data } from "./entries";
import { staleness } from "./freshness";

/** Date de construction du site, fournie par Vite. */
declare const __BUILT__: string;

const day = (date: string) => new Date(`${date}T12:00`).toLocaleDateString("fr-FR", { dateStyle: "medium" });

/** De quand datent le site et la liste des chansons, pour repérer un import en panne. */
export function SiteState() {
  const [data, setData] = useState<Data | null>();
  useEffect(() => {
    loadEntries()
      .then(setData)
      .catch(() => setData(null));
  }, []);
  const problem = data && staleness(data, Date.now());
  return (
    <>
      <h3>État du site</h3>
      <dl className="state">
        <dt>Version en ligne</dt>
        <dd>{new Date(__BUILT__).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}</dd>
        {data && (
          <>
            <dt>Dernier import des chansons</dt>
            <dd>{day(data.imported)}</dd>
            <dt>Dernière émission importée</dt>
            <dd>
              {day(data.updated)}
              {data.last && <small>avec « {data.last} »</small>}
            </dd>
            <dt>Chansons</dt>
            <dd>
              {data.songs.length.toLocaleString("fr-FR")}, dont{" "}
              {data.songs.filter((s) => s.video).length.toLocaleString("fr-FR")} avec vidéo
            </dd>
          </>
        )}
      </dl>
      {data === null && <p className="error">La liste des chansons ne se charge pas.</p>}
      {data && <p className={problem ? "error" : ""}>{problem ?? "Tout est à jour. L'import se fait chaque lundi."}</p>}
    </>
  );
}
