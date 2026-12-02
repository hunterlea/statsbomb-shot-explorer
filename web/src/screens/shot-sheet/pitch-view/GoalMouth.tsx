import { BAR, POST_L, POST_R, type Flight } from './ballFlight'
import { BallGlyph } from '@/components/icons/Ball'
import { YARD } from '@/utils/units'

/**
 * The goal from the front, with the ball at its end y and z (for a save, where
 * the keeper stopped it). Out-of-range balls are pinned to the edge with an arrow.
 */

// Ten yards either side of the centre. The height grows with the shot,
// from just over the bar up to 7.5 yards; anything higher is pinned to the top.
const L = 30
const R = 50
const W = R - L
const MIN_H = 3.6
const MAX_H = 7.5

export function GoalMouth({ flight, className = '' }: { flight: Flight; className?: string }) {
  if (flight.heightM == null) return null
  const z = flight.heightM / 0.9144
  const H = Math.min(MAX_H, Math.max(MIN_H, z + 1.2))
  const bx = Math.min(R - 0.6, Math.max(L + 0.6, flight.endY))
  const bz = Math.min(H - 0.6, Math.max(0.45, z))
  const out = flight.endY < L + 0.6 ? 'left' : flight.endY > R - 0.6 ? 'right' : z > H - 0.6 ? 'up' : null

  return (
    <figure className={`m-0 flex flex-col gap-1.5 ${className}`}>
      <figcaption className="text-[13px] font-semibold text-ink-soft">
        {flight.kind === 'saved' ? 'Where the keeper stopped it' : 'At the goal line'}
      </figcaption>
      <div
        className="relative w-full overflow-hidden rounded-control bg-grass"
        style={{ aspectRatio: `${W} / ${H + 0.6}` }}
      >
        <svg viewBox={`${L} ${-H} ${W} ${H + 0.6}`} className="absolute inset-0 h-full w-full" role="img" aria-label={label(flight)}>
          <defs>
            <pattern id="net-front" width={0.5} height={0.5} patternUnits="userSpaceOnUse">
              <path d="M0 0 L0.5 0.5 M0.5 0 L0 0.5" stroke="var(--color-chalk)" strokeOpacity={0.35} strokeWidth={0.04} />
            </pattern>
          </defs>
          {/* Ground */}
          <rect x={L} y={0} width={W} height={0.6} fill="var(--color-grass-deep)" fillOpacity={0.3} />
          <line x1={L} y1={0} x2={R} y2={0} stroke="var(--color-chalk)" strokeOpacity={0.7} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          {/* Net, then the frame on top: thick posts and bar. */}
          <rect x={POST_L} y={-BAR} width={POST_R - POST_L} height={BAR} fill="var(--color-chalk)" fillOpacity={0.08} />
          <rect x={POST_L} y={-BAR} width={POST_R - POST_L} height={BAR} fill="url(#net-front)" />
          <path
            d={`M${POST_L} 0 L${POST_L} ${-BAR} L${POST_R} ${-BAR} L${POST_R} 0`}
            fill="none"
            stroke="var(--color-chalk)"
            strokeWidth={6}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          {/* The ball. */}
          <BallGlyph cx={bx} cy={-bz} r={0.5} ring={flight.goal ? 'var(--color-yellow)' : undefined} />
          {out && <Arrow x={bx} z={bz} dir={out} />}
        </svg>
      </div>
    </figure>
  )
}

function Arrow({ x, z, dir }: { x: number; z: number; dir: 'left' | 'right' | 'up' }) {
  const d =
    dir === 'left'
      ? `M${x - 0.8} ${-z} l0.45 -0.35 l0 0.7 Z`
      : dir === 'right'
        ? `M${x + 0.8} ${-z} l-0.45 -0.35 l0 0.7 Z`
        : `M${x} ${-z - 0.8} l-0.35 0.45 l0.7 0 Z`
  return <path d={d} fill="var(--color-chalk)" />
}

function label(f: Flight): string {
  const h = f.heightM == null ? '' : `${f.heightM.toFixed(1)} metres up`
  const side = f.endY < POST_L ? ', wide left' : f.endY > POST_R ? ', wide right' : ''
  return `Goal from the front: the ball ended ${h}${side}.`
}

/**
 * Speed, height and distance under the pitch. Missing values say so. With
 * `side` they stack as short rows on a large screen, to sit beside the goal.
 */
export function BallStats({ flight, side = false }: { flight: Flight | null; side?: boolean }) {
  const items: [string, string, string?][] = [
    [
      'Ball speed',
      flight?.speedKmh != null ? `${flight.speedKmh} km/h` : 'Not recorded',
      'Average from the shot to where it ended',
    ],
    [
      'Height',
      flight?.heightM != null ? `${flight.heightM.toFixed(1)} m` : 'Not recorded',
      flight && flight.heightM == null
        ? 'StatsBomb records height only for shots that reach the goal or the keeper'
        : 'Where the ball crossed the goal line, or where the keeper stopped it',
    ],
    ['Distance travelled', flight ? `${Math.round(flight.length * YARD)} m` : 'Not recorded'],
  ]
  return (
    <dl aria-label="The ball" className={`m-0 grid grid-cols-3 gap-2 ${side ? 'lg:w-[230px] lg:flex-none lg:grid-cols-1 lg:gap-1.5' : ''}`}>
      {items.map(([k, v, hint]) => (
        <div key={k} title={hint} className={`rounded-lg border border-line bg-card px-3 py-1.5 ${side ? 'lg:flex lg:items-baseline lg:justify-between lg:gap-3' : ''}`}>
          <dt className="text-[12px] text-muted">{k}</dt>
          <dd className={`m-0 text-[15px] font-semibold ${v.startsWith('Not') ? 'text-faint' : 'text-ink'}`}>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
