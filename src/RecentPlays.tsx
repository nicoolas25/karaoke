import { useState } from "react";
import type { Play } from "./history";
import { CountIcon, DeleteIcon, IgnoreIcon, MoreIcon } from "./icons";

type Props = { plays: Play[]; onPlays: (plays: Play[]) => void };

const PAGE = 10;
const idOf = (p: Play) => `${p.date}|${p.song}`;
const when = (date: number) =>
  new Date(date).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const count = (n: number) => `${n} ${n > 1 ? "parties" : "partie"}`;

/** Parties récentes : choisir après coup celles qui comptent, ou les supprimer. */
export function RecentPlays({ plays, onPlays }: Props) {
  const [chosen, setChosen] = useState(new Set<string>());
  const [shown, setShown] = useState(PAGE);
  const recent = plays.toSorted((a, b) => b.date - a.date);
  const picked = recent.filter((p) => chosen.has(idOf(p)));
  const isPicked = (p: Play) => chosen.has(idOf(p));

  const choose = (from: number) => {
    const list = recent.filter((p) => p.date >= from);
    setChosen(new Set(list.map(idOf)));
    setShown(Math.max(PAGE, list.length));
  };
  const toggle = (p: Play) => {
    const next = new Set(chosen);
    if (!next.delete(idOf(p))) next.add(idOf(p));
    setChosen(next);
  };
  const apply = (next: Play[]) => {
    onPlays(next);
    setChosen(new Set());
  };
  const mark = (out: true | undefined) => apply(plays.map((p) => (isPicked(p) ? { ...p, out } : p)));
  const remove = () => {
    if (confirm(`Supprimer ${count(picked.length)} pour de bon ? Les sauvegardes déjà exportées ne changent pas.`))
      apply(plays.filter((p) => !isPicked(p)));
  };

  return (
    <section>
      <h3>Parties récentes</h3>
      <div className="row">
        <button onClick={() => choose(Date.now() - 36e5)}>Dernière heure</button>
        <button onClick={() => choose(new Date().setHours(0, 0, 0, 0))}>Aujourd'hui</button>
        {picked.length > 0 && (
          <button className="quiet" onClick={() => setChosen(new Set())}>
            Ne rien choisir
          </button>
        )}
      </div>
      <p role="status">
        {picked.length ? `${count(picked.length)} : que faire ?` : "Choisissez des parties à écarter de vos progrès."}
      </p>
      {picked.length > 0 && (
        <div className="row">
          {picked.some((p) => !p.out) && (
            <button className="main" onClick={() => mark(true)}>
              <IgnoreIcon /> Ne pas compter
            </button>
          )}
          {picked.some((p) => p.out) && (
            <button onClick={() => mark(undefined)}>
              <CountIcon /> Compter
            </button>
          )}
          <button className="danger" onClick={remove}>
            <DeleteIcon /> Supprimer
          </button>
        </div>
      )}
      <ul className="plays">
        {recent.slice(0, shown).map((p) => (
          <li key={idOf(p)}>
            <label className={p.out ? "check out" : "check"}>
              <input type="checkbox" checked={isPicked(p)} onChange={() => toggle(p)} />
              <span>
                <strong>{p.song.slice(0, p.song.lastIndexOf("|"))}</strong>
                <small>
                  {when(p.date)} ·{" "}
                  {p.whole?.words !== undefined && `${p.whole.words} ${p.whole.words > 1 ? "mots" : "mot"}, `}
                  {p.right} {p.whole ? "lignes" : "mots"} sur {p.total}
                  {p.out && " · ne compte pas"}
                </small>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {recent.length > shown && (
        <button onClick={() => setShown(shown + 20)}>
          <MoreIcon /> Afficher plus
        </button>
      )}
    </section>
  );
}
