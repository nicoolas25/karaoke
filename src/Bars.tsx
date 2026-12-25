import { Fragment } from "react";
import { toWords, type Line } from "./text";

/** Une ligne, les mots qui diffèrent du disque soulignés. */
export const Words = ({ line }: { line?: Line }) =>
  line?.text.split(/\s+/).map((w, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      {line.diff?.includes(i) ? <mark>{w}</mark> : w}
    </Fragment>
  ));

type Props = { lines: Line[]; time: number; isHidden?: (i: number) => boolean };

/** Ligne en cours et ligne suivante, qui défilent. Une ligne cachée montre un tiret par mot. */
export function Karaoke({ lines, time, isHidden = () => false }: Props) {
  const now = lines.findLastIndex((l) => l.t <= time);
  const content = (i: number) =>
    isHidden(i) ? (
      toWords(lines[i].text).map((_, k) => <i key={k} className="dash" />)
    ) : (
      <span>{lines[i]?.text ? <Words line={lines[i]} /> : i === now && "♪"}</span>
    );
  return (
    <div className="bars scroll" key={now}>
      <p className={lines[now]?.text ? "bar now" : "bar"}>{content(now)}</p>
      <p className="bar">{content(now + 1)}</p>
    </div>
  );
}
