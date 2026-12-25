const DAY = 864e5;

/** Ce qui cloche dans les dates de la liste ; undefined si tout va bien. */
export function staleness({ imported, updated }: { imported: string; updated: string }, now: number) {
  // L'import a lieu chaque lundi : on lui laisse deux jours de retard.
  if (now - Date.parse(imported) > 9 * DAY)
    return "L'import du lundi n'a pas marché : la liste n'a pas été relue depuis.";
  if (Date.parse(imported) - Date.parse(updated) > 14 * DAY)
    return "L'import marche, mais le wiki n'a pas d'émission plus récente : il a pris du retard, ou l'émission est en pause.";
}
