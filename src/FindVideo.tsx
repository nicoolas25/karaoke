import { useEffect, useState } from "react";
import { BackIcon, PasteIcon, VideoIcon } from "./icons";
import { KeyForm } from "./KeyPage";
import type { Wanted } from "./lyrics";
import { findVideo, videoId, youtubeKey } from "./youtube";

/** Avec une clé d'API, la vidéo est trouvée seule. Sinon : recherche YouTube, puis lien collé. */
export function FindVideo({
  auto,
  song,
  onFound,
  onBack,
}: {
  /** Lance la recherche sans attendre, si une clé est enregistrée. */
  auto?: boolean;
  song: Wanted;
  onFound: (id: string) => void;
  onBack: () => void;
}) {
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState("");
  const query = `${song.artist} ${song.title}`;

  const search = () => {
    setStatus("Recherche de la vidéo…");
    findVideo(query)
      .then((id) => (id ? onFound(id) : setStatus("Aucune vidéo trouvée. Collez un lien ci-dessous.")))
      .catch((e: Error) => setStatus(e.message));
  };
  useEffect(() => {
    if (auto && youtubeKey()) search();
  }, []);

  const submit = (text: string) => {
    setUrl(text);
    const id = videoId(text);
    if (id) onFound(id);
    else setStatus("Ce lien YouTube n'est pas reconnu.");
  };

  return (
    <main className="home">
      <nav>
        <button className="quiet" onClick={onBack}>
          <BackIcon /> Retour
        </button>
      </nav>
      <div className="card">
        <strong>{song.title}</strong>
        <span>{song.artist}</span>
      </div>
      {status && <p role="status">{status}</p>}
      <p>Choisissez une vidéo sur YouTube, touchez Partager puis Copier le lien, et revenez ici.</p>
      <a
        className="button main"
        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`}
        target="_blank"
        rel="noopener"
      >
        <VideoIcon /> Chercher sur YouTube
      </a>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          submit(url);
        }}
      >
        <input
          aria-label="Lien YouTube"
          placeholder="Lien YouTube"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button
          type="button"
          onClick={() =>
            navigator.clipboard
              .readText()
              .then(submit)
              .catch(() => setStatus("Collez le lien dans le champ, puis validez."))
          }
        >
          <PasteIcon /> Coller
        </button>
      </form>
      <details>
        <summary>Trouver les vidéos automatiquement</summary>
        <KeyForm onSave={search} />
      </details>
    </main>
  );
}
