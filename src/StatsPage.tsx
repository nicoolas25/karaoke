import { useState } from "react";
import type { Entry } from "./entries";
import { DemoSwitch } from "./DemoSwitch";
import { counted, won, type Play } from "./history";
import { SingIcon } from "./icons";
import { RecentPlays } from "./RecentPlays";
import { ENOUGH, rates, weak, weekly, type Rate } from "./stats";
import type { Filters } from "./url";

type Props = {
  /** Toutes les parties, même celles qui ne comptent pas. */
  plays: Play[];
  onPlays: (plays: Play[]) => void;
  demo: boolean;
  onDemo: (on: boolean) => void;
  entries: Entry[];
  onFilter: (filters: Partial<Filters>) => void;
  onSize: (size: number) => void;
};

const percent = (part: number, total: number) => `${Math.round((100 * part) / total)} %`;
const detail = (r: Rate) => `${r.won} sur ${r.total}`;

/** Progrès : taux de réussite, évolution et points faibles. */
export function StatsPage({ plays: all, onPlays, demo, onDemo, entries, onFilter, onSize }: Props) {
  const plays = counted(all);
  const games = plays.filter((p) => p.aim);
  const whole = plays.filter((p) => p.whole);
  const sum = (list: Play[], key: "right" | "total") => list.reduce((s, p) => s + p[key], 0);
  const wins = games.filter(won).length;
  const groups = rates(plays, entries);
  const weaknesses = weak(groups, wins / games.length);
  const train = (r: Rate) => (r.filter ? onFilter(r.filter) : onSize(r.size!));
  return (
    <main className="home">
      <h2>Progrès</h2>
      {!plays.length && <p>Rien à montrer pour l'instant : vos prochaines parties s'inscriront ici.</p>}
      {plays.length > 0 && (
        <dl className="figures">
          <Figure name="Parties réussies" value={games.length ? percent(wins, games.length) : "–"} />
          <Figure name="Mots trouvés" value={games.length ? percent(sum(games, "right"), sum(games, "total")) : "–"} />
          <Figure name="Parties jouées" value={String(plays.length)} />
          {whole.length > 0 && (
            <Figure name="Lignes de mémoire" value={percent(sum(whole, "right"), sum(whole, "total"))} />
          )}
        </dl>
      )}
      <details>
        <summary>Choisir ce qui compte</summary>
        <DemoSwitch demo={demo} onDemo={onDemo} />
        {all.length > 0 && <RecentPlays plays={all} onPlays={onPlays} />}
      </details>
      {games.length > 0 && (
        <>
          <h3>Points faibles</h3>
          {weaknesses.length > 0 ? (
            weaknesses.map((r) => (
              <div key={r.name} className="row weak">
                <span>
                  <strong>{r.name}</strong> : {percent(r.won, r.total)} ({detail(r)})
                </span>
                <button onClick={() => train(r)}>
                  <SingIcon /> S'entraîner
                </button>
              </div>
            ))
          ) : (
            <p>
              {games.length < 2 * ENOUGH
                ? "Encore quelques parties pour les repérer."
                : "Aucun ne se détache : vos résultats sont réguliers."}
            </p>
          )}
          <Weeks weeks={weekly(plays, Date.now())} />
          {groups.map(
            ({ title, rows }) =>
              rows.length > 0 && (
                <section key={title}>
                  <h3>{title}</h3>
                  <table className="rates">
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.name} className={r.total < ENOUGH ? "few" : ""}>
                          <th scope="row">{r.name}</th>
                          <td className="track" aria-hidden>
                            <i style={{ width: `${(100 * r.won) / r.total}%` }} />
                          </td>
                          <td>
                            {percent(r.won, r.total)}
                            <small>{detail(r)}</small>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              ),
          )}
          <small>
            Une partie est réussie quand tous les mots sont trouvés. En pâle, moins de {ENOUGH} parties : le taux n'est
            pas encore fiable. Les chansons hors de la liste de l'émission n'ont ni décennie ni genre.
          </small>
        </>
      )}
    </main>
  );
}

const Figure = ({ name, value }: { name: string; value: string }) => (
  <div>
    <dt>{name}</dt>
    <dd>{value}</dd>
  </div>
);

/** Réussite semaine par semaine ; toucher une barre donne son détail. */
function Weeks({ weeks }: { weeks: Rate[] }) {
  const played = weeks.filter((w) => w.total);
  const [chosen, setChosen] = useState<string>();
  const week = weeks.find((w) => w.name === chosen) ?? played.at(-1);
  return (
    <section>
      <h3>Par semaine</h3>
      <div className="weeks">
        {weeks.map((w) => (
          <button
            key={w.name}
            disabled={!w.total}
            aria-pressed={w === week}
            aria-label={`Semaine du ${w.name} : ${w.total ? `${percent(w.won, w.total)}, ${detail(w)}` : "aucune partie"}`}
            onClick={() => setChosen(w.name)}
          >
            {w.total > 0 && <i style={{ height: `${Math.max(2, (100 * w.won) / w.total)}%` }} />}
          </button>
        ))}
      </div>
      {week ? (
        <p>
          Semaine du {week.name} : <strong>{percent(week.won, week.total)}</strong> de parties réussies ({detail(week)})
        </p>
      ) : (
        <p>Aucune partie ces douze dernières semaines.</p>
      )}
    </section>
  );
}
