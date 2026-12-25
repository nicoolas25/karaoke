import { useState } from "react";
import { BackIcon, DeleteIcon, SaveIcon } from "./icons";
import { saveYoutubeKey, youtubeKey } from "./youtube";

/** Saisie de la clé, avec la façon de l'obtenir. */
export function KeyForm({ onSave }: { onSave: () => void }) {
  const [key, setKey] = useState("");
  return (
    <>
      <p>
        Il faut une clé gratuite « YouTube Data API v3 », à créer dans la{" "}
        <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">
          console Google
        </a>
        . Limitez-la au site {location.origin}. Elle reste dans ce navigateur et permet 100 recherches par jour.
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          saveYoutubeKey(key);
          setKey("");
          onSave();
        }}
      >
        <input
          aria-label="Clé YouTube"
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          required
        />
        <button>
          <SaveIcon /> Enregistrer
        </button>
      </form>
    </>
  );
}

/** Clé qui trouve seule la vidéo des chansons sans vidéo. */
export function KeyPage({ onBack }: { onBack: () => void }) {
  const [saved, setSaved] = useState(!!youtubeKey());
  return (
    <main className="home">
      <nav>
        <button className="quiet" onClick={onBack}>
          <BackIcon /> Retour
        </button>
      </nav>
      <h2>Clé YouTube</h2>
      <p>Pour les chansons en pointillés, elle évite de chercher la vidéo à la main.</p>
      <p role="status">{saved ? "Une clé est enregistrée." : "Aucune clé enregistrée."}</p>
      {saved && (
        <button
          className="danger"
          onClick={() => {
            saveYoutubeKey("");
            setSaved(false);
          }}
        >
          <DeleteIcon /> Effacer la clé
        </button>
      )}
      <KeyForm onSave={() => setSaved(true)} />
    </main>
  );
}
