import type { LucideIcon } from "lucide-react";
import { CloseIcon, HomeIcon, MatchIcon, RetryIcon, SettingsIcon, SongsIcon, StatsIcon } from "./icons";
import { useUpdate } from "./update";
import type { Target } from "./url";

export type Tab = "home" | "list" | "match" | "stats" | "more";

const TABS: [Tab, string, LucideIcon][] = [
  ["home", "Accueil", HomeIcon],
  ["list", "Chansons", SongsIcon],
  ["match", "Match", MatchIcon],
  ["stats", "Progrès", StatsIcon],
  ["more", "Réglages", SettingsIcon],
];

/** Onglet auquel appartient un écran ; aucun pendant une chanson, qui garde toute la place. */
export const tabOf = (page: Target): Tab | null => {
  if (page.view === "song" || (page.view === "match" && page.singing)) return null;
  if (page.view === "review") return "home";
  if (page.view === "find") return "list";
  if (page.view === "rules" || page.view === "key" || page.view === "display" || page.view === "backup") return "more";
  return page.view;
};

type Props = { current: Tab; onTab: (tab: Tab) => void; demo: boolean; onDemo: (on: boolean) => void };

/** Barre d'onglets : en bas sur un téléphone, en haut sur un grand écran. */
export const Tabs = ({ current, onTab, demo, onDemo }: Props) => {
  const update = useUpdate();
  return (
    <nav className={demo || update ? "tabbar with-demo" : "tabbar"} aria-label="Navigation principale">
      {update && !demo && (
        <button className="demo" onClick={() => location.reload()}>
          <RetryIcon /> Nouvelle version en ligne. Recharger
        </button>
      )}
      {demo && (
        <button className="demo" onClick={() => onDemo(false)}>
          <CloseIcon /> Mode démo : rien ne compte. Arrêter
        </button>
      )}
      {TABS.map(([tab, name, Icon]) => (
        <button key={tab} aria-current={tab === current ? "page" : undefined} onClick={() => onTab(tab)}>
          <Icon />
          {name}
        </button>
      ))}
    </nav>
  );
};
