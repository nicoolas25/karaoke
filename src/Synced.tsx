import type { Sync } from "./songs";

/** Coche des chansons dont les paroles sont calées sur la vidéo ; atténuée tant que personne ne l'a vérifié. */
export const Synced = ({ sync }: { sync?: Sync }) =>
  sync && (
    <em className={sync === "sûr" ? "synced" : "synced likely"}>✓ {sync === "sûr" ? "Calée" : "Calage probable"}</em>
  );
