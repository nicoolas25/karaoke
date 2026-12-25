import { Words } from "./Bars";
import type { Song } from "./songs";

/** Toutes les paroles, à déplier : le texte de l'émission comparé à celui du disque. */
export function Lyrics({ song }: { song: Song }) {
  const count = song.lines.filter((l) => l.lrc).length;
  return (
    <details className="full">
      <summary>
        Toutes les paroles
        {song.wiki &&
          (count ? ` (${count} ${count > 1 ? "lignes diffèrent" : "ligne diffère"})` : " (aucune différence)")}
      </summary>
      <p>
        {song.wiki
          ? "Texte de l'émission. La version du disque s'affiche au-dessus des mots soulignés, ou sous la ligne quand le disque en chante davantage."
          : "Texte du disque : celui de l'émission n'a pas été trouvé pour cette chanson."}
      </p>
      <ol>
        {song.lines.map((line, i) => (
          <li key={i}>
            <Words line={line} />
            {line.lrc && !line.versions?.length && <small>Disque : {line.lrc}</small>}
          </li>
        ))}
      </ol>
    </details>
  );
}
