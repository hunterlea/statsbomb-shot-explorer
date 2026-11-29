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

/** Pixel radius of a dot, and how close a click has to be to pick one. */
const MISS_R = 4.5
const GOAL_R = 5.5
const HIT_R = 9

/** The chalk lines of the attacking half, in screen yards. */
export function HalfPitchLines({ depth = HALF_DEPTH, halfway = true }: { depth?: number; halfway?: boolean }) {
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
      <rect x={36} y={-1.6} width={8} height={1.6} vectorEffect="non-scaling-stroke" />
      <circle cx={40} cy={12} r={0.45} fill="var(--color-chalk)" stroke="none" />
    </g>
  )
}

type Props = {
  shots: PlotShot[]
  selectedId: string | null
  /** Whether the selected shot went in, for the marker's colour. */
  selectedGoal: boolean
  onPick: (shot: PlotShot) => void
}

export function Pitch({ shots, selectedId, selectedGoal, onPick }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  // Only the attacking half is drawn. Misses first, so goals sit on top.
  const { drawn, ownHalf } = useMemo(() => {
    const inHalf = shots.filter((s) => s.x >= 120 - HALF_DEPTH)
    const sorted = [...inHalf].sort((a, b) => a.goal - b.goal)
    return { drawn: sorted, ownHalf: shots.length - inHalf.length }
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

  const pickAt = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    const cx = clientX - rect.left
    const cy = clientY - rect.top
    let best: PlotShot | null = null
    let bestD = HIT_R * HIT_R
    // Goals are on top, so search them first by walking backwards.
    for (let i = drawn.length - 1; i >= 0; i--) {
      const s = drawn[i]!
      const dx = (s.y / HALF_WIDTH) * rect.width - cx
      const dy = ((120 - s.x) / HALF_DEPTH) * rect.height - cy
      const d = dx * dx + dy * dy
      if (d < bestD) {
        bestD = d
        best = s
      }
    }
    if (best) onPick(best)
  }

  const selected = selectedId ? drawn.find((s) => s.shot_id === selectedId) : undefined

  return (
    <div className="mx-auto mt-2 flex w-full max-w-[960px] flex-col gap-3">
      <div ref={boxRef} className="relative w-full" style={{ aspectRatio: `${HALF_WIDTH} / ${HALF_DEPTH}` }}>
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

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[14px] text-chalk/90">
        <span className="text-[13px] text-chalk/75">
          Attacking upwards. Click any dot to analyse the shot.
          {ownHalf > 0 && ` ${ownHalf.toLocaleString()} shots from the team's own half are not shown.`}
        </span>
        <span className="flex gap-4">
          <span className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="size-3 rounded-full bg-yellow" />
            Goal
          </span>
          <span className="inline-flex items-center gap-2">
            <span aria-hidden="true" className="size-3 rounded-full bg-chalk/55" />
            No goal
          </span>
        </span>
      </div>
    </div>
  )
}
