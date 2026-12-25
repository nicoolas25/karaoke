import { useState } from "react";
import { compare, fromFile, lastExport, merge, noteExport, toFile, unsaved, type Saved } from "./backup";
import { AddIcon, BackIcon, CloseIcon, DeleteIcon, DownloadIcon, ShareIcon } from "./icons";

type Props = { saved: Saved; onRestore: (saved: Saved) => void; onBack: () => void };

const count = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const songs = (n: number) => count(n, "chanson", "chansons");
const games = (n: number) => count(n, "partie", "parties");
const matches = (n: number) => count(n, "match", "matchs");
const day = (date: string | number) => new Date(date).toLocaleDateString("fr-FR", { dateStyle: "long" });

/** Exporter et retrouver ce que l'application garde sur l'appareil. */
export function BackupPage({ saved, onRestore, onBack }: Props) {
  const [other, setOther] = useState<ReturnType<typeof fromFile>>();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [exported, setExported] = useState(lastExport);
  const fresh = unsaved([...saved.plays, ...saved.matches], exported);
  const pasted = saved.songs.filter((s) => s.pasted).length;

  const name = `a-vous-de-chanter-${new Date().toLocaleDateString("sv")}`;
  // Android ne laisse pas partager un fichier .json depuis une page web : même contenu, en .txt.
  const file = new File([toFile(saved)], `${name}.txt`, { type: "text/plain" });
  const done = () => {
    noteExport();
    setExported(lastExport());
    setError("");
    setStatus("Sauvegarde exportée. Gardez ce fichier ailleurs que sur ce téléphone.");
  };
  const share = () =>
    navigator
      .share({ files: [file] })
      .then(done)
      // Partage annulé : rien à signaler.
      .catch((e) => e.name !== "AbortError" && setError("Le partage n'a pas marché. Essayez « Télécharger »."));
  const download = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([file], { type: "application/json" }));
    link.download = `${name}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    done();
  };
  const read = async (picked?: File) => {
    setStatus("");
    setError("");
    setOther(undefined);
    if (!picked) return;
    try {
      setOther(fromFile(await picked.text()));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const restore = (next: Saved, message: string) => {
    try {
      onRestore(next);
      setStatus(message);
    } catch {
      setError("Il n'y a plus assez de place dans ce navigateur pour tout importer.");
    }
    setOther(undefined);
  };

  const change = other && compare(saved, other);
  return (
    <main className="home">
      <nav>
        <button className="quiet" onClick={onBack}>
          <BackIcon /> Retour
        </button>
      </nav>
      <h2>Sauvegarde</h2>
      <p className="warning">
        <strong>Stockage temporaire.</strong> Vos scores, vos calages et vos réglages ne sont que dans ce navigateur.
        Ils disparaissent si vous effacez ses données ou changez de téléphone, et le navigateur peut les effacer pour
        faire de la place. Exportez-les régulièrement.
      </p>
      <p>
        Sur cet appareil : {songs(saved.songs.length)}, {games(saved.plays.length)} et {matches(saved.matches.length)}.{" "}
        {exported ? `Dernier export le ${day(exported)}` : "Aucun export pour l'instant"}
        {fresh > 0 && `, ${games(fresh)} à sauvegarder`}.
      </p>
      {navigator.canShare?.({ files: [file] }) && (
        <button className="main" onClick={share}>
          <ShareIcon /> Partager ma sauvegarde
        </button>
      )}
      <button onClick={download}>
        <DownloadIcon /> Télécharger ma sauvegarde
      </button>
      <small>
        Le fichier contient vos chansons, calages, scores, parties, matchs et réglages. Il ne contient ni paroles,
        retéléchargées à la première ouverture de chaque chanson, ni votre clé YouTube.
        {pasted > 0 && ` Les paroles collées à la main (${songs(pasted)}) seront donc à recoller.`}
      </small>

      <h2>Importer</h2>
      <label className="file">
        Choisir une sauvegarde
        <input
          type="file"
          onChange={(e) => {
            read(e.target.files?.[0]);
            // Permet de choisir à nouveau le même fichier.
            e.target.value = "";
          }}
        />
      </label>
      {other && change && (
        <section className="effect">
          <strong>
            Sauvegarde{other.date && ` du ${day(other.date)}`} : {songs(other.songs.length)},{" "}
            {games(other.plays.length)}
            {other.matches.length > 0 && `, ${matches(other.matches.length)}`}
            {change.rules > 0 && `, ${count(change.rules, "réglage modifié", "réglages modifiés")}`}
          </strong>
          <p>
            Réunir ajoute {songs(change.newSongs)} et {games(change.newPlays)}
            {change.newMatches > 0 && `, ainsi que ${matches(change.newMatches)}`}
            {change.newSyncs > 0 &&
              `, et reprend ${count(change.newSyncs, "calage plus récent", "calages plus récents")}`}
            . Rien n'est perdu.
          </p>
          <button className="main" onClick={() => restore(merge(saved, other), "Sauvegarde réunie avec vos données.")}>
            <AddIcon /> Réunir
          </button>
          <p>
            Remplacer efface d'abord tout ce qui est sur cet appareil
            {change.lostSongs + change.lostPlays + change.lostMatches > 0
              ? `, dont ${songs(change.lostSongs)}, ${games(change.lostPlays)} et ${matches(change.lostMatches)} qui ne sont pas dans la sauvegarde.`
              : "."}
          </p>
          <button
            className="danger"
            onClick={() => restore(other, "Vos données viennent maintenant de la sauvegarde.")}
          >
            <DeleteIcon /> Tout remplacer
          </button>
          <button className="quiet" onClick={() => setOther(undefined)}>
            <CloseIcon /> Annuler
          </button>
        </section>
      )}
      {status && <p role="status">{status}</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </main>
  );
}
