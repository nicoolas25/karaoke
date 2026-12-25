type Props = { onGo: (view: "backup" | "rules") => void };

/** Réglages et sauvegarde. */
export const MorePage = ({ onGo }: Props) => (
  <main className="home">
    <h2>Plus</h2>
    <button className="card" onClick={() => onGo("backup")}>
      <strong>Sauvegarde</strong>
      <small>Exporter ou retrouver vos chansons, scores, matchs et calages.</small>
    </button>
    <button className="card" onClick={() => onGo("rules")}>
      <strong>Règles de coupure</strong>
      <small>Choisir comment les passages à deviner sont tirés, et la révision du jour.</small>
    </button>
  </main>
);
