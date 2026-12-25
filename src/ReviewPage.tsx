import type { Entry } from "./entries";
import { BackIcon, SettingsIcon, SingIcon } from "./icons";
import { BOXES, dayOf, type Item, type plan } from "./review";
import type { Rules } from "./rules";
import { keyOf } from "./songs";

type Props = {
  today: ReturnType<typeof plan>;
  rules: Rules;
  onItem: (item: Item) => void;
  onSong: (song: Entry) => void;
  onRules: () => void;
  onBack: () => void;
};

const words = (n: number) => (n > 1 ? `${n} mots` : "1 mot");
const ago = (days: number) => (days < 1 ? "aujourd'hui" : days === 1 ? "hier" : `il y a ${days} jours`);

/** Révision du jour : les passages à revoir, puis quelques chansons jamais jouées. */
export function ReviewPage({ today, rules, onItem, onSong, onRules, onBack }: Props) {
  const { items, due, fresh, reviewed, waiting } = today;
  const now = dayOf(Date.now());
  const next = Math.min(...items.map((i) => i.due).filter((d) => d > now));
  const later = waiting - due.length;
  return (
    <main className="home">
      <nav>
        <button className="quiet" onClick={onBack}>
          <BackIcon /> Retour
        </button>
      </nav>
      <h2>Révision du jour</h2>
      {reviewed > 0 && <p>{reviewed > 1 ? `${reviewed} passages revus` : "1 passage revu"} aujourd'hui.</p>}
      {due.length > 0 && (
        <>
          <p>
            {due.length > 1 ? `${due.length} passages à revoir` : "1 passage à revoir"}
            {later > 0 && `, et ${later} de plus les jours suivants`}. La musique part {rules.intro} s avant la coupure.
          </p>
          <button className="main" onClick={() => onItem(due[0])}>
            <SingIcon /> Commencer
          </button>
          <ul className="songs">
            {due.map((item) => {
              const [title, artist] = item.song.split("|");
              return (
                <li key={`${item.song}|${item.aim.size}|${item.aim.hash}`}>
                  <button className="card" onClick={() => onItem(item)}>
                    <strong>{title}</strong>
                    <span>{artist}</span>
                    <small>
                      {words(item.aim.size)} · {item.box ? "réussi" : item.fails ? "raté" : "réussi avec les initiales"}{" "}
                      {ago(now - item.last)}
                    </small>
                    <b aria-label={`Boîte ${item.box + 1} sur ${BOXES.length}`}>
                      {item.box + 1}/{BOXES.length}
                    </b>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {!due.length && (
        <p>
          {items.length
            ? `Rien d'autre à revoir aujourd'hui.${Number.isFinite(next) ? ` Prochain passage ${next - now > 1 ? `dans ${next - now} jours` : "demain"}.` : ""}`
            : "Chaque passage joué reviendra ici au bon moment. Chantez une première chanson pour commencer."}
        </p>
      )}
      {fresh.length > 0 && (
        <>
          <h2>À découvrir</h2>
          <p>Jamais jouées ici, et souvent demandées dans l'émission.</p>
          <ul className="songs">
            {fresh.map((s) => (
              <li key={keyOf(s)}>
                <button className="card" onClick={() => onSong(s)}>
                  <strong>{s.title}</strong>
                  <span>{s.artist}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <details>
        <summary>Comment est-ce choisi ?</summary>
        <div className="help">
          <p>
            C'est la méthode de Leitner. Chaque passage joué est rangé dans une boîte, de 1 à {BOXES.length}. Plus la
            boîte est haute, plus il revient tard : après {BOXES.slice(0, -1).join(", ")} puis {BOXES.at(-1)} jours.
          </p>
          <ul>
            <li>Raté : retour dans la boîte 1, à revoir demain.</li>
            <li>Réussi le jour prévu : une boîte de plus.</li>
            <li>Réussi avec les initiales : il reste dans sa boîte.</li>
            <li>Réussi avant le jour prévu : rien ne change.</li>
            <li>Chanson entière : chaque ligne ratée devient un passage à revoir.</li>
          </ul>
          <p>
            Au plus {rules.reviewCount} passages et {rules.reviewNew} nouvelles chansons par jour.
          </p>
          <button onClick={onRules}>
            <SettingsIcon /> Changer ces nombres
          </button>
        </div>
      </details>
    </main>
  );
}
