import { Fragment } from "react";
import { toWords, type Line } from "./text";

/** Une ligne ; les mots qui diffèrent du disque sont soulignés, avec la version du disque au-dessus. */
export const Words = ({ line }: { line?: Line }) => {
  const words = line?.text.split(/\s+/) ?? [];
  return words.map((w, i) => {
    const version = line!.versions?.find((v) => v.from <= i && i < v.from + v.count);
    if (version && version.from !== i) return null;
    return (
      <Fragment key={i}>
        {i > 0 && " "}
        {version ? (
          <ruby>
            <mark>{words.slice(i, i + version.count).join(" ")}</mark>
            <rt>{version.lrc || "(absent)"}</rt>
          </ruby>
        ) : (
          w
        )}
      </Fragment>
    );
  });
};

type Props = { lines: Line[]; time: number; isHidden?: (i: number) => boolean };

/** Ligne en cours et ligne suivante. Une ligne cachée montre un tiret par mot. */
export function Karaoke({ lines, time, isHidden = () => false }: Props) {
  const now = lines.findLastIndex((l) => l.t <= time);
  const content = (i: number) =>
    isHidden(i) ? (
      toWords(lines[i].text).map((_, k) => <i key={k} className="dash" />)
    ) : (
      <span>{lines[i]?.text ? <Words line={lines[i]} /> : i === now && "♪"}</span>
    );
  return (
    <div className="bars">
      <p className={lines[now]?.text ? "bar now" : "bar"}>{content(now)}</p>
      <p className="bar next">{content(now + 1)}</p>
    </div>
  );
}
