type Props = { onGo: (view: "backup" | "display" | "rules") => void };

/** Réglages et sauvegarde. */
export const MorePage = ({ onGo }: Props) => (
  <main className="home">
    <h2>Réglages</h2>
    <button className="card" onClick={() => onGo("backup")}>
      <strong>Sauvegarde</strong>
      <small>Exporter ou retrouver vos chansons, scores, matchs et calages.</small>
    </button>
    <button className="card" onClick={() => onGo("display")}>
      <strong>Disposition en plein écran</strong>
      <small>Pour une télé ou un téléphone : place de la vidéo et taille des paroles.</small>
    </button>
    <button className="card" onClick={() => onGo("rules")}>
      <strong>Choix des passages</strong>
      <small>Choisir comment les passages à deviner sont tirés, et la révision du jour.</small>
    </button>
  </main>
);
