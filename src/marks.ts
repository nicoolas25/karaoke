/** Repères reliant l'enregistrement à la vidéo : à `rec` secondes d'enregistrement, la vidéo en était à `video`. */
export type Mark = { rec: number; video: number };

/** Ajoute un repère quand la vidéo n'avance plus au même pas que l'enregistrement : pause, chargement, saut. */
export function addMark(marks: Mark[], mark: Mark) {
  const last = marks.at(-1);
  if (!last || Math.abs(mark.video - last.video - (mark.rec - last.rec)) > 0.25) marks.push(mark);
}

/** Où se trouve le passage `from`–`to` de la vidéo dans l'enregistrement ; le dernier essai, s'il a été chanté plusieurs fois. */
export function locate(marks: Mark[], length: number, from: number, to: number): [start: number, end: number] | null {
  for (let i = marks.length - 1; i >= 0; i--) {
    const { rec, video } = marks[i];
    const stop = marks[i + 1]?.rec ?? length;
    const middle = rec + (from + to) / 2 - video;
    if (middle < rec || middle >= stop) continue;
    // Une pause au milieu de la ligne : on garde aussi ce qui la précède ou la suit.
    const start = i > 0 && from < video ? rec - (video - from) : rec + from - video;
    return [Math.max(0, start), Math.min(length, rec + to - video)];
  }
  return null;
}
