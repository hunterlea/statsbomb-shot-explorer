import { useRef, useState } from 'react'

/**
 * The pitch.
 *
 * Hand-drawn SVG rather than a component library — there isn't one worth using,
 * and the pitch is a fixed 120 by 80 grid, which SVG handles natively.
 *
 * The turf is the one saturated element on the page: deep floodlit green with
 * mow stripes for spatial reference, chalk lines at reduced opacity, and the
 * shots drawn as a chalk-dust cloud with goals in signal amber.
 *
 * Coordinates: StatsBomb uses 0-120 along the length and 0-80 across the
 * width, with 0,0 at their own goal. We flip x so the attacking direction is
 * left to right, which reads better on screen.
 */

const LENGTH = 120
const WIDTH = 80

/** Mow stripes run across the width, one every 15 units. */
const STRIPES = Array.from({ length: LENGTH / 15 }, (_, i) => i * 15)

/**
 * StatsBomb (0-120) to screen (0-120). Only x is flipped.
 *
 * Not exported: this is only used inside this file, and a component file that
 * exports only components reloads faster in development.
 */
function toScreen(x: number, y: number): { x: number; y: number } {
  return { x: LENGTH - x, y }
}

/**
 * One penalty area, with the "D" (penalty arc) and the spot. The arc is the
 * part of the 9.15-yard circle around the spot that sits outside the box:
 * it meets the box line at 7.32 yards either side of the centre.
 */
function PenaltyArea({ left }: { left: boolean }) {
  const boxX = left ? 0 : LENGTH - 16.5
  const spotX = left ? 11 : LENGTH - 11
  const lineX = left ? 16.5 : LENGTH - 16.5
  const top = WIDTH / 2 - 20.16
  const arcTop = WIDTH / 2 - 7.32
  const arcBottom = WIDTH / 2 + 7.32
  // The arc bulges towards the halfway line: clockwise on the left side,
  // anti-clockwise on the right.
  const sweep = left ? 1 : 0

  return (
    <g>
      <rect x={boxX} y={top} width={16.5} height={40.32} fill="none" />
      <rect
        x={left ? 0 : LENGTH - 5.5}
        y={WIDTH / 2 - 9.16}
        width={5.5}
        height={18.32}
        fill="none"
      />
      <path
        d={`M ${lineX} ${arcTop} A 9.15 9.15 0 0 ${sweep} ${lineX} ${arcBottom}`}
        fill="none"
      />
      <circle cx={spotX} cy={WIDTH / 2} r={0.35} fill="var(--color-pitch-line)" stroke="none" />
    </g>
  )
}

export type PitchProps = {
  /** Shots to draw, in StatsBomb coordinates. Null positions are filtered out. */
  shots?: { x: number | null; y: number | null; goal: number }[]
  /** Called when a shot is clicked. */
  onShotClick?: (index: number) => void
  /** Called when the pitch is clicked away from any shot. */
  onPitchClick?: () => void
}

export function Pitch({ shots = [], onShotClick, onPitchClick }: PitchProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [hovered, setHovered] = useState<number | null>(null)

  // A shot is only worth drawing if we know where it is. The type predicate
  // narrows the null positions away for the drawing code below.
  const drawable = shots.filter(
    (s): s is { x: number; y: number; goal: number } => s.x != null && s.y != null,
  )

  return (
    /*
     * Fills whatever height the shell gives it. The aspect ratio lives in the
     * viewBox, so the pitch scales to fit rather than driving its own height
     * from its width — inside the fixed-height desk the column can be taller
     * or wider than 120:80 and the drawing stays centred.
     */
    <div className="relative flex min-h-0 flex-1 flex-col">
      <svg
        ref={svgRef}
        viewBox={`-6 -6 ${LENGTH + 12} ${WIDTH + 12}`}
        preserveAspectRatio="xMidYMid meet"
        className="min-h-0 w-full flex-1 bg-pitch"
        onClick={() => onPitchClick?.()}
        role="img"
        aria-label="Football pitch showing shot locations"
      >
        {/* Mow stripes, for spatial reference under the cloud of dots. */}
        <g>
          {STRIPES.map((x) => (
            <rect
              key={x}
              x={x}
              y={0}
              width={15}
              height={WIDTH}
              fill="#ffffff"
              fillOpacity={(x / 15) % 2 === 1 ? 0.045 : 0}
            />
          ))}
        </g>

        {/* Chalk markings. */}
        <g
          stroke="var(--color-pitch-line)"
          strokeOpacity={0.7}
          strokeWidth={0.25}
          fill="none"
          vectorEffect="non-scaling-stroke"
        >
          {/* Touchlines */}
          <rect x={0} y={0} width={LENGTH} height={WIDTH} />

          {/* Halfway line */}
          <line x1={LENGTH / 2} y1={0} x2={LENGTH / 2} y2={WIDTH} />

          {/* Centre circle and spot */}
          <circle cx={LENGTH / 2} cy={WIDTH / 2} r={9.15} />
          <circle
            cx={LENGTH / 2}
            cy={WIDTH / 2}
            r={0.35}
            fill="var(--color-pitch-line)"
            stroke="none"
          />

          <PenaltyArea left />
          <PenaltyArea left={false} />

          {/* Goals, slightly heavier than the rest of the chalk. */}
          <line x1={-1.2} y1={WIDTH / 2 - 3.66} x2={-1.2} y2={WIDTH / 2 + 3.66} strokeWidth={0.6} />
          <line
            x1={LENGTH + 1.2}
            y1={WIDTH / 2 - 3.66}
            x2={LENGTH + 1.2}
            y2={WIDTH / 2 + 3.66}
            strokeWidth={0.6}
          />
        </g>

        {/* Shots: chalk dust, goals in the accent colour. */}
        <g>
          {drawable.map((shot, i) => {
            const p = toScreen(shot.x, shot.y)
            const isHovered = hovered === i
            return (
              <circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={shot.goal ? 1.0 : isHovered ? 0.85 : 0.55}
                fill={shot.goal ? 'var(--color-accent)' : '#f1f6ee'}
                fillOpacity={shot.goal ? (isHovered ? 1 : 0.9) : isHovered ? 0.95 : 0.55}
                stroke={isHovered ? 'var(--color-ink)' : 'none'}
                strokeWidth={0.3}
                className="cursor-pointer"
                onClick={(e) => {
                  // Stop the click bubbling up to the pitch's own handler,
                  // which would clear the selection straight away.
                  e.stopPropagation()
                  onShotClick?.(i)
                }}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered(null)}
              />
            )
          })}
        </g>
      </svg>

      {hovered !== null && drawable[hovered] && (
        <div className="pointer-events-none absolute top-3 left-3 rounded-[2px] bg-ink/90 px-2 py-1 font-mono text-[11px] text-panel">
          {drawable[hovered].goal ? 'Goal' : 'No goal'}
        </div>
      )}

      <p className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-1 pt-1.5 font-mono text-[11px] text-ink-soft">
        <span>Attacking left to right. StatsBomb grid, 120 by 80. Click any dot to inspect it.</span>
        <span>{drawable.length.toLocaleString()} dots plotted</span>
      </p>
    </div>
  )
}
