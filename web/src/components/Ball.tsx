/**
 * A football, for where the ball ended: white with a dark centre panel and
 * the edges of the panels around it. Drawn in a 24-unit box.
 */
export function BallGlyph({ cx, cy, r, ring }: { cx: number; cy: number; r: number; ring?: string }) {
  const k = r / 11
  return (
    <g transform={`translate(${cx} ${cy}) scale(${k})`}>
      {ring && <circle r={14} fill={ring} />}
      <circle r={11} fill="var(--color-card)" stroke="var(--color-ink)" strokeWidth={2} />
      <path d="M0 -4.2 L4 -1.3 L2.5 3.4 L-2.5 3.4 L-4 -1.3 Z" fill="var(--color-ink)" />
      <path
        d="M0 -4.2 L0 -10.4 M4 -1.3 L9.9 -3.2 M2.5 3.4 L6.1 8.4 M-2.5 3.4 L-6.1 8.4 M-4 -1.3 L-9.9 -3.2"
        stroke="var(--color-ink)"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </g>
  )
}

/** The ball as an inline icon, `size` pixels across. */
export function BallIcon({ size, ring }: { size: number; ring?: string }) {
  const half = ring ? 14 : 12
  return (
    <svg width={size} height={size} viewBox={`${-half} ${-half} ${half * 2} ${half * 2}`} aria-hidden="true" className="block">
      <BallGlyph cx={0} cy={0} r={11} ring={ring} />
    </svg>
  )
}
