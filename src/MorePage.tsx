import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { lastExport } from "./backup";
import { DemoSwitch } from "./DemoSwitch";
import { layoutOf, LAYOUTS, type Display } from "./display";
import { DisplayIcon, DrawIcon, KeyIcon, ReviewIcon, SaveIcon, SingIcon } from "./icons";
import { changedIn, TOPICS, type Rules, type Topic } from "./rules";
import { SiteState } from "./SiteState";
import type { Target } from "./url";
import { youtubeKey } from "./youtube";

type Props = {
  rules: Rules;
  display: Display;
  /** Parties et matchs pas encore exportés. */
  unsaved: number;
  demo: boolean;
  onDemo: (on: boolean) => void;
  onGo: (target: Target) => void;
};

/** Réglages de toute l'application, chacun avec sa valeur en cours. */
export function MorePage({ rules, display, unsaved, demo, onDemo, onGo }: Props) {
  const own = changedIn("coupure", rules).length;
  const card = (Icon: LucideIcon, title: string, target: Target, now: ReactNode) => (
    <button className="card" onClick={() => onGo(target)}>
      <strong>
        <Icon /> {title}
      </strong>
      <small>{now}</small>
    </button>
  );
  const topic = (Icon: LucideIcon, name: Topic, now: ReactNode) =>
    card(Icon, TOPICS[name].title, { view: "rules", topic: name }, now);
  const exported = lastExport();
  return (
    <main className="home settings">
      <h2>Réglages</h2>
      <h3>Jouer</h3>
      {topic(
        DrawIcon,
        "coupure",
        own ? `${own} ${own > 1 ? "règles modifiées" : "règle modifiée"}` : "Règles d'origine",
      )}
      {topic(
        SingIcon,
        "deroulement",
        `Départ court : ${rules.intro} s · chanson entière : ${rules.shown} lignes affichées`,
      )}
      {topic(ReviewIcon, "revision", `Par jour : ${rules.reviewCount} passages, ${rules.reviewNew} nouvelles chansons`)}
      <h3>Écran</h3>
      {card(
        DisplayIcon,
        "Disposition en plein écran",
        { view: "display" },
        `${LAYOUTS[layoutOf(display)][0]} · paroles à ${display.zoom} %`,
      )}
      <h3>Mes données</h3>
      {card(
        SaveIcon,
        "Sauvegarde",
        { view: "backup" },
        `${exported ? `Dernier export le ${new Date(exported).toLocaleDateString("fr-FR", { dateStyle: "long" })}` : "Aucun export"}${unsaved ? ` · ${unsaved} à sauvegarder` : ""}`,
      )}
      {card(
        KeyIcon,
        "Clé YouTube",
        { view: "key" },
        youtubeKey() ? "Enregistrée" : "Aucune : les vidéos se choisissent à la main",
      )}
      <DemoSwitch demo={demo} onDemo={onDemo} />
      <SiteState />
    </main>
  );
}
