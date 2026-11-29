import { useEffect, useMemo, useRef, useState } from 'react'
import type { PlotShot } from '../queries'

/**
 * The shot map: the attacking half of the pitch, goal at the top.
 *
 * StatsBomb puts every shot on a 120 by 80 yard grid with the shooting team
 * attacking towards x = 120, so no flip is needed. Turned to attack upwards,
 * StatsBomb's y (0 on the attacker's left) runs left to right across the
 * screen and x runs up the screen:
 *
 *   across = y          (0 to 80)
 *   down   = 120 - x    (0 at the goal line, 60 at halfway)
 *
 * The markings are SVG. The dots are drawn on a canvas, because one SVG node
 * per shot gets slow well before 20,000 shots. A click finds the nearest dot.
 */

export const HALF_WIDTH = 80
export const HALF_DEPTH = 60

/** Pixel radius of a dot. */
const MISS_R = 4.5
const GOAL_R = 5.5

/**
 * A click looks at every shot in a square this many pixels across, centred on
 * it: about a fingertip. One shot opens; more open the list of them.
 */
const AREA = 44
/** The most shots a list or a stepper holds, nearest first. */
const MAX_NEARBY = 200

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

type Props = {
  shots: PlotShot[]
  selectedId: string | null
  /** Whether the selected shot went in, for the marker's colour. */
  selectedGoal: boolean
  /** A shot to point out, such as the one under the pointer in the list. */
  hoverId?: string | null
  /** One shot was clicked. `nearby` is it and the shots around it, nearest first. */
  onPick: (shot: PlotShot, nearby: PlotShot[]) => void
  /** Several shots were under the click, nearest first; where, in % of the pitch. */
  onArea: (shots: PlotShot[], at: { left: number; top: number }) => void
  /** The square to outline, in % of the pitch, while its list is open. */
  area: { left: number; top: number } | null
  /** Drawn over the pitch, such as the list of shots in the square. */
  children?: React.ReactNode
  /** Under the pitch, as wide as it. */
  below?: React.ReactNode
}

export function Pitch({ shots, selectedId, selectedGoal, hoverId = null, onPick, onArea, area, children, below }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  // Only the attacking half is drawn. Misses first, so goals sit on top.
  const drawn = useMemo(() => {
    const inHalf = shots.filter((s) => s.x >= 120 - HALF_DEPTH)
    return [...inHalf].sort((a, b) => a.goal - b.goal)
  }, [shots])

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !size.w) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(size.w * dpr)
    canvas.height = Math.round(size.h * dpr)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size.w, size.h)

    // Dots shrink with the pitch on small screens. Fewer dots can afford to
    // be more solid.
    const scale = Math.max(0.5, Math.min(1, size.w / 960))
    const missAlpha = drawn.length > 5000 ? 0.18 : drawn.length > 1000 ? 0.3 : 0.5
    for (const s of drawn) {
      const px = (s.y / HALF_WIDTH) * size.w
      const py = ((120 - s.x) / HALF_DEPTH) * size.h
      ctx.beginPath()
      ctx.arc(px, py, (s.goal ? GOAL_R : MISS_R) * scale, 0, Math.PI * 2)
      ctx.fillStyle = s.goal ? 'rgba(255,210,63,0.85)' : `rgba(246,248,241,${missAlpha})`
      ctx.fill()
    }
  }, [drawn, size])

  /** The drawn shots in the square around a point (in pixels), nearest first. */
  const inSquare = (cx: number, cy: number, w: number, h: number): PlotShot[] => {
    const half = AREA / 2
    const hits: { s: PlotShot; d: number }[] = []
    for (const s of drawn) {
      const dx = (s.y / HALF_WIDTH) * w - cx
      const dy = ((120 - s.x) / HALF_DEPTH) * h - cy
      if (Math.abs(dx) <= half && Math.abs(dy) <= half) hits.push({ s, d: dx * dx + dy * dy })
    }
    // Nearest first; at the same distance, goals first, since they sit on top.
    hits.sort((a, b) => a.d - b.d || b.s.goal - a.s.goal)
    return hits.slice(0, MAX_NEARBY).map((h) => h.s)
  }

  const pickAt = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    const cx = clientX - rect.left
    const cy = clientY - rect.top
    const hits = inSquare(cx, cy, rect.width, rect.height)
    if (!hits.length) return
    if (hits.length === 1) {
      const only = hits[0]!
      const px = (only.y / HALF_WIDTH) * rect.width
      const py = ((120 - only.x) / HALF_DEPTH) * rect.height
      // The stepper in the sheet walks the shots around this one.
      onPick(only, inSquare(px, py, rect.width, rect.height))
      return
    }
    onArea(hits, { left: (cx / rect.width) * 100, top: (cy / rect.height) * 100 })
  }

  const selected = selectedId ? drawn.find((s) => s.shot_id === selectedId) : undefined
  const hovered = hoverId ? drawn.find((s) => s.shot_id === hoverId) : undefined

  return (
    <div
      className="mx-auto flex w-full flex-col gap-3"
      // As wide as the column allows (up to 1200px), but short enough that the
      // header, totals, pitch and the white space at the top of the footer
      // all fit on the first screen: --pitch-reserve (index.css) is all but the
      // pitch. It never shrinks below 480px wide.
      style={{ maxWidth: `min(1200px, max(480px, calc((100dvh - var(--pitch-reserve)) * ${HALF_WIDTH / HALF_DEPTH})))` }}
    >
      <div
        ref={boxRef}
        className="relative w-full"
        // The goal is drawn above the pitch's top line (3.3% of its height,
        // 2.5% of its width), so leave room for it plus a gap.
        style={{ aspectRatio: `${HALF_WIDTH} / ${HALF_DEPTH}`, marginTop: 'calc(2.5% + 8px)' }}
      >
        <svg
          viewBox={`-1 -2 ${HALF_WIDTH + 2} ${HALF_DEPTH + 3}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={{ left: '-1.25%', top: '-3.333%', width: '102.5%', height: '105%' }}
        >
          <HalfPitchLines />
        </svg>
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full cursor-pointer"
          role="img"
          aria-label={`Shot map of the attacking half: ${drawn.length.toLocaleString()} shots. Click a dot to analyse that shot.`}
          onClick={(e) => pickAt(e.clientX, e.clientY)}
        />
        {area && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute z-[2] -translate-x-1/2 -translate-y-1/2 rounded-md border-2 border-dashed border-yellow bg-yellow/15"
            style={{ left: `${area.left}%`, top: `${area.top}%`, width: AREA, height: AREA }}
          />
        )}
        {children}
        {hovered && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute z-[3] size-[30px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-yellow shadow-[0_0_0_3px_rgba(6,20,11,0.55),0_0_14px_4px_rgba(255,210,63,0.55)]"
            style={{
              left: `${(hovered.y / HALF_WIDTH) * 100}%`,
              top: `${((120 - hovered.x) / HALF_DEPTH) * 100}%`,
            }}
          >
            <span className={`absolute inset-[6px] rounded-full ${hovered.goal ? 'bg-yellow' : 'bg-chalk'}`} />
          </span>
        )}
        {selected && (
          <span
            aria-hidden="true"
            className={`pick pointer-events-none absolute size-[22px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] ${
              selectedGoal ? 'border-yellow bg-ink' : 'border-chalk bg-ink'
            }`}
            style={{
              left: `${(selected.y / HALF_WIDTH) * 100}%`,
              top: `${((120 - selected.x) / HALF_DEPTH) * 100}%`,
            }}
          />
        )}
      </div>
      {below}
    </div>
  )
}

/**
 * The key, off the pitch so it never covers a dot, with a question mark
 * that holds the notes about what is drawn.
 */
export function PitchKey({ notes, className = '' }: { notes: string[]; className?: string }) {
  return (
    <div className={`flex items-center gap-4 text-[14px] text-chalk sm:text-[15px] ${className}`}>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden="true" className="size-3.5 rounded-full bg-yellow" />
        Goal
      </span>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden="true" className="size-3.5 rounded-full bg-chalk/60" />
        No goal
      </span>
      {notes.length > 0 && (
        <span className="group relative inline-flex">
          <button
            type="button"
            aria-label="About this map"
            aria-describedby="pitch-notes"
            className="grid size-7 place-items-center rounded-full border-2 border-chalk/70 font-display text-[15px] leading-none font-bold text-chalk hover:bg-chalk/15 focus-visible:outline-3 focus-visible:outline-yellow"
          >
            ?
          </button>
          <span
            id="pitch-notes"
            role="tooltip"
            className="pointer-events-none invisible absolute top-[calc(100%+8px)] right-0 z-30 flex w-[min(300px,80vw)] flex-col gap-1.5 rounded-lg bg-white px-3 py-2.5 text-left text-[13px] leading-snug text-ink opacity-0 shadow-[0_10px_30px_rgba(6,20,11,0.4)] transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
          >
            {notes.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </span>
        </span>
      )}
    </div>
  )
}
