import type { ReactNode } from "react";
import { useUpdate } from "./update";
import type { Target } from "./url";

export type Tab = "home" | "list" | "match" | "stats" | "more";

const TABS: [Tab, string, ReactNode][] = [
  ["home", "Accueil", <path key="i" d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" />],
  [
    "list",
    "Chansons",
    <path key="i" d="M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0m11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0" />,
  ],
  ["match", "Match", <path key="i" d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 4 1 5 3 5m10-5h3c0 4-1 5-3 5m-5 4v5m-4 0h8" />],
  ["stats", "Progrès", <path key="i" d="M5 20v-7m7 7V4m7 16V9" />],
  ["more", "Réglages", <path key="i" d="M4 7h16M4 12h16M4 17h16" />],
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
        Nouvelle version en ligne. Recharger
      </button>
    )}
    {demo && (
      <button className="demo" onClick={() => onDemo(false)}>
        Mode démo : rien ne compte. Arrêter
      </button>
    )}
    {TABS.map(([tab, name, icon]) => (
      <button key={tab} aria-current={tab === current ? "page" : undefined} onClick={() => onTab(tab)}>
        <svg viewBox="0 0 24 24" aria-hidden>
          {icon}
        </svg>
        {name}
      </button>
    ))}
  </nav>
  );
};
