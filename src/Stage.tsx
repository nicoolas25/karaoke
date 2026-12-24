/** Décor : anneaux lumineux et poussière d'étoiles, comme sur les écrans du plateau. */
const rings = [
  { r: 190, arc: 300, turn: 20, w: 2 },
  { r: 270, arc: 420, turn: 200, w: 4 },
  { r: 360, arc: 700, turn: 110, w: 3 },
  { r: 455, arc: 560, turn: 290, w: 6 },
  { r: 560, arc: 900, turn: 30, w: 4 },
];
// Suite pseudo-aléatoire fixe : le ciel ne change pas d'un rendu à l'autre.
const stars = Array.from({ length: 90 }, (_, i) => ({
  x: (i * 397) % 1000,
  y: (i * 619 + i * i * 7) % 1000,
  r: 0.7 + ((i * 13) % 7) / 4,
  o: 0.35 + ((i * 29) % 10) / 16,
}));

export const Stage = () => (
  <svg className="decor" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" aria-hidden>
    {stars.map((s, i) => (
      <circle key={i} cx={s.x} cy={s.y} r={s.r} opacity={s.o} fill="#bfe9ff" />
    ))}
    {rings.map(({ r, arc, turn, w }, i) => (
      <g key={r} fill="none" strokeLinecap="round" transform={`rotate(${turn} 500 500)`}>
        <circle cx="500" cy="500" r={r} stroke="#000a3a" strokeOpacity=".35" strokeWidth="26" />
        <g className={i % 2 ? "turn back" : "turn"} strokeDasharray={`${arc} 9999`}>
          {/* Halo en couches : bien moins coûteux qu'un filtre flou sur mobile. */}
          <circle cx="500" cy="500" r={r} stroke="#1590ff" strokeOpacity=".12" strokeWidth={w * 7} />
          <circle cx="500" cy="500" r={r} stroke="#22b4ff" strokeOpacity=".28" strokeWidth={w * 3} />
          <circle cx="500" cy="500" r={r} stroke="#a8f0ff" strokeWidth={w} />
        </g>
      </g>
    ))}
  </svg>
);
