import { useEffect, useState } from "react";
import type { Wanted } from "./lyrics";
import { describe, effort, level, LEVELS, type Stats } from "./difficulty";
import type { Song } from "./songs";
import { normalize } from "./text";
import { DECADES, SORTS, TYPES, type Filters, type SongType, type Sort } from "./url";

/** Passages dans chaque liste : [depuis toujours, depuis 2 ans]. */
type Entry = Wanted & {
  classic: [number, number];
  same: [number, number];
  decade?: number;
  types?: SongType[];
  stats?: Stats;
};
type Data = { updated: string; songs: Entry[] };
type Props = {
  songs: Song[];
  filters: Filters;
  onFilter: (filters: Filters) => void;
  onPick: (videoId: string, song: Wanted) => void;
  onFind: (song: Wanted) => void;
  onDraw: (pool: Wanted[]) => void;
  onBack: () => void;
};

const PAGE = 50;
const LISTS = { classic: "Classique", same: "Même chanson" } as const;
const PERIODS = ["Depuis toujours", "Depuis 2 ans"];

/** Du plus petit au plus grand. */
const ORDERS: Record<Sort, (stats: Stats) => number> = {
  faciles: effort,
  difficiles: (s) => -effort(s),
  courtes: (s) => s[1],
  longues: (s) => -s[1],
  lentes: (s) => s[2],
  rapides: (s) => -s[2],
};
const entries = <K extends string>(names: Record<K, string>) => Object.entries(names) as [K, string][];

/** Chansons de l'émission, les plus jouées d'abord. */
export function Catalogue({ songs, filters, onFilter, onPick, onFind, onDraw, onBack }: Props) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  const { list, period, query, decade, type, sort } = filters;
  const [shown, setShown] = useState(PAGE);
  const filter = (change: Partial<Filters>) => {
    onFilter({ ...filters, ...change });
    setShown(PAGE);
  };

  useEffect(() => {
    // Le navigateur garde les fichiers 10 minutes : on vérifie que la liste va bien avec cette version du code.
    fetch("catalogue.json", { cache: "no-cache" })
      .then((r) => r.json())
      .then(setData)
      .catch(() => setError("La liste ne se charge pas. Vérifiez votre connexion."));
  }, []);

  const owned = (e: Entry) => songs.find((s) => s.title === e.title && s.artist === e.artist);
  const pick = (e: Entry) => {
    const song = owned(e);
    if (song) onPick(song.videoId, e);
    else if (e.video) onPick(e.video, e);
    else onFind(e);
  };

  const listed = (data?.songs ?? []).filter(
    (e) => e[list][period] > 0 && normalize(e.title + e.artist).includes(normalize(query)),
  );
  const matches = (change: Partial<Filters>) => {
    const { decade, type, level: wanted } = { ...filters, ...change };
    return (e: Entry) =>
      (!decade || e.decade === decade) &&
      (!type || (type === "autres" ? !e.types : !!e.types?.includes(type))) &&
      (!wanted || (e.stats ? level(e.stats) : "inconnue") === wanted);
  };
  // Chaque choix annonce combien de chansons il laisserait.
  const count = (change: Partial<Filters>) => ` (${listed.filter(matches(change)).length})`;

  const mostPlayed = (a: Entry, b: Entry) => b[list][period] - a[list][period] || b[list][0] - a[list][0];
  // Une chanson non mesurée passe après les autres.
  const rank = (e: Entry) => (sort && e.stats ? ORDERS[sort](e.stats) : Infinity);
  const found = listed.filter(matches({})).sort((a, b) => (sort && rank(a) - rank(b)) || mostPlayed(a, b));

  // Au hasard : seulement les chansons jouables tout de suite.
  const ready = found.flatMap((e) => {
    const song = owned(e);
    return song ? [{ ...e, video: song.videoId }] : e.video && !e.unsynced ? [e] : [];
  });

  return (
    <main className="home">
      <nav>
        <button className="quiet" onClick={onBack}>
          ← Retour
        </button>
      </nav>
      <h2>Chansons de l'émission</h2>
      <div className="tabs">
        {(Object.keys(LISTS) as (keyof typeof LISTS)[]).map((l) => (
          <button key={l} aria-pressed={l === list} onClick={() => filter({ list: l })}>
            {LISTS[l]}
          </button>
        ))}
      </div>
      <input
        type="search"
        aria-label="Titre ou artiste"
        placeholder="Titre ou artiste"
        value={query}
        onChange={(e) => filter({ query: e.target.value })}
      />
      <div className="moments">
        {([1, 0] as const).map((p) => (
          <button key={p} aria-pressed={p === period} onClick={() => filter({ period: p })}>
            {PERIODS[p]}
          </button>
        ))}
      </div>
      <div className="tabs">
        <Select
          label="Décennie"
          all="Toutes décennies"
          value={decade}
          options={DECADES.map((d) => [d, `Années ${d}${count({ decade: d })}`])}
          onChange={(value) => filter({ decade: Number(value) || undefined })}
        />
        <Select
          label="Type de chanson"
          all="Tous les types"
          value={type}
          options={entries(TYPES).map(([t, name]) => [t, name + count({ type: t })])}
          onChange={(value) => filter({ type: value as SongType | undefined })}
        />
        <Select
          label="Difficulté"
          all="Toutes difficultés"
          value={filters.level}
          options={entries({ ...LEVELS, inconnue: "Non mesurée" }).map(([l, name]) => [l, name + count({ level: l })])}
          onChange={(value) => filter({ level: value as Filters["level"] })}
        />
        <Select
          label="Ordre"
          all="Les plus jouées"
          value={sort}
          options={entries(SORTS)}
          onChange={(value) => filter({ sort: value as Sort | undefined })}
        />
      </div>
      {error && <p className="error">{error}</p>}
      <button className="main" disabled={!ready.length} onClick={() => onDraw(ready)}>
        Tirer une chanson au hasard
      </button>
      {data && (
        <p>
          {found.length} chansons, dont {found.filter((e) => e.video).length} prêtes à jouer. Pour les autres, en
          pointillés, il reste à choisir la vidéo. À droite, le nombre de passages dans cette liste. La difficulté
          additionne les mots à retenir (sans les lignes répétées) et le débit en mots par minute.
        </p>
      )}
      <ul className="songs">
        {found.slice(0, shown).map((e) => (
          <li key={`${e.title}|${e.artist}`}>
            <button className={`card ${owned(e) ? "owned" : e.video ? "" : "todo"}`} onClick={() => pick(e)}>
              <strong>{e.title}</strong>
              <span>{e.artist}</span>
              {e.stats && <small>{describe(e.stats)}</small>}
              <b aria-label={`${e[list][period]} passages`}>{e[list][period]}</b>
            </button>
          </li>
        ))}
      </ul>
      {found.length > shown && <button onClick={() => setShown(shown + PAGE)}>Afficher plus</button>}
      {data && (
        <small>
          Données du <a href="https://n-oubliez-pas-les-paroles.fandom.com/fr/">wiki Fandom NOPLP</a> (
          <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.fr">CC BY-SA</a>), via{" "}
          <a href="https://github.com/MickaelFontes/noplp-stats">noplp-stats</a>, passages comptés jusqu'au{" "}
          {new Date(`${data.updated}T12:00`).toLocaleDateString("fr-FR")}.
        </small>
      )}
    </main>
  );
}

type SelectProps = {
  label: string;
  /** Choix par défaut, qui ne filtre rien. */
  all: string;
  value?: string | number;
  options: [string | number, string][];
  onChange: (value?: string) => void;
};

const Select = ({ label, all, value = "", options, onChange }: SelectProps) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value || undefined)}>
    <option value="">{all}</option>
    {options.map(([key, name]) => (
      <option key={key} value={key}>
        {name}
      </option>
    ))}
  </select>
);
