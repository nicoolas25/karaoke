import { Fragment, type CSSProperties } from "react";
import { sungLength } from "./rhythm";
import type { Line } from "./text";

/** Une ligne, les mots qui diffèrent du disque soulignés. */
export const Words = ({ line }: { line?: Line }) =>
  line?.text.split(/\s+/).map((w, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      {line.diff?.includes(i) ? <mark>{w}</mark> : w}
    </Fragment>
  ));

/** Ligne en cours qui se remplit au rythme du chant, et ligne suivante. */
export function Karaoke({ lines, time, rate }: { lines: Line[]; time: number; rate: number }) {
  const i = lines.findLastIndex((l) => l.t <= time);
  const line = lines[i];
  const next = lines[i + 1];
  const length = (line && sungLength(lines, i, rate)) || 1;
  const progress = line ? Math.min(1, (time - line.t) / length) : 0;
  return (
    <div className="bars">
      <p className="bar now" style={{ "--p": `${progress * 100}%` } as CSSProperties}>
        <span>{line?.text ? <Words line={line} /> : "♪"}</span>
      </p>
      <p className="bar next">
        <span>
          <Words line={next} />
        </span>
      </p>
    </div>
  );
}
