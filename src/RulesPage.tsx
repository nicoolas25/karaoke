import { useState } from "react";
import { candidates } from "./game";
import { changed, RULES, SECTIONS, summary, type Rules } from "./rules";
import type { Song } from "./songs";
import { Structure } from "./Structure";

type Props = {
  rules: Rules;
  onRules: (rules: Rules) => void;
  songs: Song[];
  /** Chanson sur laquelle montrer l'effet des règles. */
  id?: string;
  onBack: () => void;
};

/** Comment les passages sont choisis, et de quoi tout changer. */
export function RulesPage({ rules, onRules, songs, id, onBack }: Props) {
  const own = changed(rules);
  // Sans ses paroles, une chanson ne montre rien.
  const ready = songs.filter((s) => s.lines.length);
  return (
    <main className="home rules">
      <nav>
        <button className="quiet" onClick={onBack}>
          ← Retour
        </button>
      </nav>
      <h2>Choix des passages</h2>
      <p>Une coupure est tirée au sort parmi tous les endroits que vos règles autorisent. En ce moment :</p>
      <ul>
        {summary(rules).map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      {ready.length > 0 && <Effect rules={rules} songs={ready} id={id} />}
      <button disabled={!own.length} onClick={() => onRules(RULES)}>
        {own.length ? `Tout remettre à zéro (${own.length} modifié${own.length > 1 ? "s" : ""})` : "Réglages d'origine"}
      </button>
      {SECTIONS.map(({ title, fields }, i) => (
        <details key={title} open={i === 0}>
          <summary>{title}</summary>
          {fields.map((f) => {
            const set = (value: number | boolean) => onRules({ ...rules, [f.key]: value });
            const value = rules[f.key];
            const show = (v: number | boolean) =>
              "min" in f ? `${String(v).replace(".", ",")}${f.unit}` : v ? "oui" : "non";
            return (
              <div key={f.key} className="rule">
                <label className={"min" in f ? "size" : "check"}>
                  {"min" in f ? (
                    <>
                      <span>
                        {f.label} : <b>{show(value)}</b>
                      </span>
                      <input
                        type="range"
                        min={f.min}
                        max={f.max}
                        step={f.step ?? 1}
                        value={Number(value)}
                        onChange={(e) => set(Number(e.target.value))}
                      />
                    </>
                  ) : (
                    <>
                      <input type="checkbox" checked={Boolean(value)} onChange={(e) => set(e.target.checked)} />
                      {f.label}
                    </>
                  )}
                </label>
                <small>{f.help}</small>
                {own.includes(f.key) && (
                  <button className="quiet" onClick={() => set(RULES[f.key])}>
                    Remettre à {show(RULES[f.key])}
                  </button>
                )}
              </div>
            );
          })}
        </details>
      ))}
      <small>Ces réglages restent sur cet appareil. Les remettre à zéro ne touche ni vos scores ni vos calages.</small>
    </main>
  );
}

/** Où la coupure peut tomber dans une chanson, avec ces règles. */
function Effect({ rules, songs, id }: { rules: Rules; songs: Song[]; id?: string }) {
  const [chosen, setChosen] = useState(id);
  const [size, setSize] = useState(5);
  const song = songs.find((s) => s.videoId === chosen) ?? songs[0];
  const places = candidates(song.lines, size, "Au hasard", "tous", { asked: song.asked, rules });
  return (
    <section className="effect">
      <label>
        Effet sur
        <select value={song.videoId} onChange={(e) => setChosen(e.target.value)}>
          {songs.map((s) => (
            <option key={s.videoId} value={s.videoId}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
      <label className="size">
        {size > 1 ? `${size} mots manquants` : "1 mot manquant"}
        <input type="range" min={1} max={15} value={size} onChange={(e) => setSize(Number(e.target.value))} />
      </label>
      <Structure lines={song.lines} places={places} moment="Au hasard" />
      {!places.length && <p className="error">Aucun endroit possible : assouplissez une règle.</p>}
    </section>
  );
}
