import { useState } from "react";

const REACH = 2;
const FINE = 0.05;

type Props = { offset: number; onOffset: (offset: number) => void };

export const seconds = (offset: number) =>
  `${offset < 0 ? "−" : "+"}${Math.abs(offset).toFixed(2).replace(".", ",")} s`;

/** Décalage des paroles : le curseur couvre REACH secondes de part et d'autre du dernier calage au toucher. */
export function Offset({ offset, onOffset }: Props) {
  const [center, setCenter] = useState(offset);
  if (Math.abs(offset - center) > REACH + FINE / 2) setCenter(offset);
  return (
    <div className="offset">
      <output>Décalage : {seconds(offset)}</output>
      <button aria-label="Paroles plus tôt de 0,05 s" onClick={() => onOffset(offset - FINE)}>
        −
      </button>
      <input
        type="range"
        aria-label="Décalage des paroles"
        min={center - REACH}
        max={center + REACH}
        step={FINE}
        value={offset}
        onChange={(e) => onOffset(Number(e.target.value))}
      />
      <button aria-label="Paroles plus tard de 0,05 s" onClick={() => onOffset(offset + FINE)}>
        +
      </button>
      <small>Paroles plus tôt</small>
      <small>Paroles plus tard</small>
    </div>
  );
}
