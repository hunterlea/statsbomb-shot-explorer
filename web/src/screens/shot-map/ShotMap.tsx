import { useEffect, useMemo, useRef, useState } from 'react'
import type { PlotShot } from '@/data/queries'
import { HalfPitchLines } from '@/components/pitch/HalfPitchLines'
import { formatCount } from '@/utils/format'
import { HALF_DEPTH, HALF_WIDTH } from '@/utils/pitchGeometry'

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

export function ShotMap({ shots, selectedId, selectedGoal, hoverId = null, onPick, onArea, area, children, below }: Props) {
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
      // 480-1200px wide, short enough that header, totals, pitch and footer top fit on screen.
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
          aria-label={`Shot map of the attacking half: ${formatCount(drawn.length)} shots. Click a dot to analyse that shot.`}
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
