import { useEffect, useState } from "react";
import { loadEntries, ready, type Data, type Entry } from "./entries";
import type { Wanted } from "./lyrics";
import { brief, effort, level, LEVELS, measure, type Stats } from "./difficulty";
import { DrawIcon, MoreIcon } from "./icons";
import { keyOf, syncOf, type Song } from "./songs";
import { MySongs } from "./MySongs";
import { Synced } from "./Synced";
import { normalize } from "./text";
import { DECADES, SORTS, TYPES, type Filters, type SongType, type Sort } from "./url";

type Props = {
  songs: Song[];
  onSongs: (songs: Song[]) => void;
  filters: Filters;
  onFilter: (filters: Filters) => void;
  onPick: (videoId: string, song?: Wanted) => void;
  onFind: (song: Wanted) => void;
  onDraw: (pool: Wanted[]) => void;
};

const PAGE = 50;
const LISTS = { classic: "Classique", same: "Même chanson", mine: "Déjà ouvertes" } as const;
const LEVEL_NAMES = { ...LEVELS, inconnue: "Non mesurée" };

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
export function Catalogue({ songs, onSongs, filters, onFilter, onPick, onFind, onDraw }: Props) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  const { period, query, decade, type, sort } = filters;
  const mine = filters.list === "mine";
  const list = filters.list === "mine" ? "classic" : filters.list;
  const [shown, setShown] = useState(PAGE);
  const filter = (change: Partial<Filters>) => {
    onFilter({ ...filters, ...change });
    setShown(PAGE);
  };

  useEffect(() => {
    loadEntries()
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

  // Une chanson ajoutée par lien YouTube n'est pas dans l'émission : ni passages, ni décennie, ni type.
  const known = new Map((data?.songs ?? []).map((e) => [keyOf(e), e]));
  const opened = (song: Song): Entry => ({
    ...(known.get(keyOf(song)) ?? { title: song.title, artist: song.artist, classic: [0, 0], same: [0, 0] }),
    stats: known.get(keyOf(song))?.stats ?? measure(song.lines) ?? undefined,
  });
  const listed = (mine ? songs.map(opened) : (data?.songs ?? []).filter((e) => e[list][0] > 0)).filter((e) =>
    normalize(e.title + e.artist).includes(normalize(query)),
  );
  const matches = (change: Partial<Filters>) => {
    const { period, decade, type, level: wanted } = { ...filters, ...change };
    return (e: Entry) =>
      (!period || e[list][1] > 0 || (mine && e.same[1] > 0)) &&
      (!decade || e.decade === decade) &&
      (!type || (type === "autres" ? !e.types : !!e.types?.includes(type))) &&
      (!wanted || (e.stats ? level(e.stats) : "inconnue") === wanted);
  };
  // Chaque choix annonce combien de chansons il laisserait.
  const count = (change: Partial<Filters>) => ` (${listed.filter(matches(change)).length})`;

  // Les chansons déjà ouvertes restent dans leur ordre : la dernière d'abord.
  const usual = (a: Entry, b: Entry) => (mine ? 0 : b[list][period] - a[list][period] || b[list][0] - a[list][0]);
  // Une chanson non mesurée passe après les autres.
  const rank = (e: Entry) => (sort && e.stats ? ORDERS[sort](e.stats) : Infinity);
  const found = listed.filter(matches({})).sort((a, b) => (sort && rank(a) - rank(b)) || usual(a, b));

  const playable = ready(found, songs);
  const chosen = [
    period && "depuis 2 ans",
    decade && `années ${decade}`,
    type && TYPES[type],
    filters.level && LEVEL_NAMES[filters.level],
    sort && SORTS[sort].toLowerCase(),
  ].filter(Boolean);

  return (
    <main className="home">
      <h2>Chansons</h2>
      <div className="tabs three">
        {(Object.keys(LISTS) as (keyof typeof LISTS)[]).map((l) => (
          <button key={l} aria-pressed={l === filters.list} onClick={() => filter({ list: l })}>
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
      {(!mine || songs.length > 0) && (
        <details>
          <summary>Filtres et ordre{chosen.length > 0 && ` : ${chosen.join(", ")}`}</summary>
          <div className="tabs">
            <Select
              label="Passages dans l'émission"
              all="Depuis toujours"
              value={period || undefined}
              options={[[1, `Depuis 2 ans${count({ period: 1 })}`]]}
              onChange={(value) => filter({ period: value ? 1 : 0 })}
            />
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
              options={entries(LEVEL_NAMES).map(([l, name]) => [l, name + count({ level: l })])}
              onChange={(value) => filter({ level: value as Filters["level"] })}
            />
            <Select
              label="Ordre"
              all={mine ? "Les dernières ouvertes" : "Les plus jouées"}
              value={sort}
              options={entries(SORTS)}
              onChange={(value) => filter({ sort: value as Sort | undefined })}
            />
          </div>
        </details>
      )}
      {mine ? (
        <MySongs
          found={found.map((e) => songs.find((s) => keyOf(s) === keyOf(e))!)}
          songs={songs}
          onSongs={onSongs}
          entries={data?.songs ?? []}
          onOpen={onPick}
          onDraw={onDraw}
        />
      ) : (
        <>
          {error && <p className="error">{error}</p>}
          <button className="main" disabled={!playable.length} onClick={() => onDraw(playable)}>
            <DrawIcon /> Tirer une chanson au hasard
          </button>
          {data && (
            <details>
              <summary>
                {found.length} chansons, dont {found.filter((e) => e.video).length} prêtes à jouer
              </summary>
              <p>
                Pour les autres, en pointillés, il reste à choisir la vidéo. À droite, le nombre de passages dans cette
                liste. La difficulté additionne les mots à retenir (sans les lignes répétées) et le débit en mots par
                minute.
              </p>
            </details>
          )}
          <ul className="songs">
            {found.slice(0, shown).map((e) => (
              <li key={`${e.title}|${e.artist}`}>
                <button className={`card ${owned(e) ? "owned" : e.video ? "" : "todo"}`} onClick={() => pick(e)}>
                  <strong>{e.title}</strong>
                  <span>{e.artist}</span>
                  <Synced sync={syncOf(e, owned(e))} />
                  {e.stats && <small>{brief(e.stats)}</small>}
                  <b aria-label={`${e[list][period]} passages`}>{e[list][period]}</b>
                </button>
              </li>
            ))}
          </ul>
          {found.length > shown && (
            <button onClick={() => setShown(shown + PAGE)}>
              <MoreIcon /> Afficher plus
            </button>
          )}
          {data && (
            <small>
              Données du <a href="https://n-oubliez-pas-les-paroles.fandom.com/fr/">wiki Fandom NOPLP</a> (
              <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.fr">CC BY-SA</a>), jusqu'au{" "}
              {new Date(`${data.updated}T12:00`).toLocaleDateString("fr-FR")}. Passages d'avant mai 2026 comptés par{" "}
              <a href="https://github.com/MickaelFontes/noplp-stats">noplp-stats</a>.
            </small>
          )}
        </>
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
