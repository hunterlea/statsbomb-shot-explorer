import { HALF_DEPTH, HALF_WIDTH } from '../../utils/pitchGeometry'

/** The chalk lines of the attacking half, in screen yards. */
export function HalfPitchLines({
  depth = HALF_DEPTH,
  halfway = true,
  goal = true,
}: {
  depth?: number
  halfway?: boolean
  /** Draw the outline of the goal. The shot sheet draws its own. */
  goal?: boolean
}) {
  return (
    <g
      fill="none"
      stroke="var(--color-chalk)"
      strokeWidth={2.5}
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    >
      <path
        d={`M0 ${depth} L0 0 L${HALF_WIDTH} 0 L${HALF_WIDTH} ${depth}`}
        vectorEffect="non-scaling-stroke"
      />
      {halfway && depth >= HALF_DEPTH && (
        <>
          <line x1={0} y1={HALF_DEPTH} x2={HALF_WIDTH} y2={HALF_DEPTH} vectorEffect="non-scaling-stroke" />
          <path d="M30 60 A10 10 0 0 1 50 60" vectorEffect="non-scaling-stroke" />
        </>
      )}
      {/* Penalty area, six-yard box and the D. */}
      <rect x={18} y={0} width={44} height={18} vectorEffect="non-scaling-stroke" />
      <rect x={30} y={0} width={20} height={6} vectorEffect="non-scaling-stroke" />
      <path d="M32 18 A10 10 0 0 0 48 18" vectorEffect="non-scaling-stroke" />
      {/* The goal, just behind the line. */}
      {goal && <rect x={36} y={-1.6} width={8} height={1.6} vectorEffect="non-scaling-stroke" />}
      <circle cx={40} cy={12} r={0.45} fill="var(--color-chalk)" stroke="none" />
    </g>
  )
}
