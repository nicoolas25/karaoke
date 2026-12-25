import { Words } from "./Bars";
import type { Song } from "./songs";
import { wikiUrl } from "./wiki";

/** Toutes les paroles, à déplier : le texte de l'émission comparé à celui du disque. */
export function Lyrics({ song }: { song: Song }) {
  const count = song.lines.filter((l) => l.lrc).length;
  return (
    <details className="full">
      <summary>
        Toutes les paroles
        {song.wiki === null && " (version du disque)"}
        {song.wiki &&
          (count ? ` (${count} ${count > 1 ? "lignes diffèrent" : "ligne diffère"})` : " (aucune différence)")}
      </summary>
      <p>
        {song.wiki ? (
          <>
            Texte du <a href={wikiUrl(song.wiki)}>wiki de l'émission</a>. La version du disque s'affiche au-dessus des
            mots <mark>soulignés</mark>, ou sous la ligne quand le disque en chante davantage.
          </>
        ) : song.wiki === null ? (
          "Texte du disque : celui de l'émission n'a pas été trouvé pour cette chanson."
        ) : (
          "Texte du disque, en attendant celui de l'émission."
        )}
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
