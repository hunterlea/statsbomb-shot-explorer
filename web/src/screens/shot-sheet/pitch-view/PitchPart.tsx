import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react'
import type { FreezeLayer } from '@/models/xgModels'
import type { Player, Shot } from '@/data/schemas'
import { FreezeFrame, FreezeFrameKey, frameAspect } from './FreezeFrame'
import { ballEndOf, ballFlight } from './ballFlight'
import { FRAME_TIP, LAYER_LABELS, LAYER_TIPS, NO_LAYERS } from './layers'
import { TOOLTIP_CLASS } from '@/components/ui/tooltip'

/**
 * The Pitch page's pitch: the freeze frame with every player and the ball's
 * path, its key, a Freeze Frame Data pill and, while it is on, a pill for
 * each feature drawing. With `fit` the frame
 * grows to fill the space it is given without overflowing it.
 */
export function PitchPart({
  shot,
  players,
  loading,
  layers,
  onToggleLayer,
  withFrame,
  onWithFrame,
  fit = false,
}: {
  shot: Shot
  players: Player[]
  loading: boolean
  layers: Record<FreezeLayer, boolean>
  onToggleLayer: (l: FreezeLayer) => void
  /** Show the freeze frame's players and feature drawings. */
  withFrame: boolean
  onWithFrame: (on: boolean) => void
  fit?: boolean
}) {
  const colRef = useRef<HTMLDivElement>(null)
  const controlsRef = useRef<HTMLDivElement>(null)
  const [fitWidth, setFitWidth] = useState(0)
  const aspect = shot.x == null ? 1 : frameAspect(shot.x)

  // With `fit`, the frame is as large as the visible part of the parent
  // (a scrolling column) allows once the key and toggles under it have their
  // room. The part itself is only as tall as its content, so whatever follows
  // it in the column sits right under the toggles.
  useLayoutEffect(() => {
    if (!fit) return
    const col = colRef.current
    const box = col?.parentElement
    const controls = controlsRef.current
    if (!col || !box || !controls) return
    const measure = () =>
      setFitWidth(Math.floor(Math.min(col.clientWidth, (box.clientHeight - controls.offsetHeight) * aspect)))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(box)
    ro.observe(controls)
    return () => ro.disconnect()
  }, [fit, aspect])

  if (shot.x == null || shot.y == null) {
    return <p className="text-[14px] text-muted">This shot has no recorded location.</p>
  }

  let note: string | null = null
  if (!shot.has_freeze_frame) note = 'This shot has no freeze frame, so only the shooter is shown.'
  else if (loading) note = 'Loading the freeze frame...'
  else if (!players.length) note = 'No player positions were recorded for this shot.'

  const ball = ballEndOf(shot)
  const flight = ball ? ballFlight(shot.x, shot.y, ball) : null
  const hasPlayers = players.length > 0
  const showFrame = hasPlayers && withFrame
  const frame = (
    <FreezeFrame
      shotX={shot.x}
      shotY={shot.y}
      players={players}
      showPlayers={showFrame}
      layers={showFrame ? layers : NO_LAYERS}
      ball={ball}
    />
  )

  return (
    <div ref={colRef} data-tip-bounds className={fit ? 'flex flex-col items-center' : 'flex flex-col'}>
      {fit ? <div style={{ width: fitWidth }}>{frame}</div> : frame}
      <div ref={controlsRef} className="flex w-full flex-none flex-col gap-2 pt-2" style={fit ? { maxWidth: Math.max(fitWidth, 480) } : undefined}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FreezeFrameKey
            players={showFrame}
            open={showFrame && layers.shadow}
            path={flight ? (flight.goal ? 'goal' : 'miss') : null}
          />
        </div>
        {note && <p className="m-0 text-[13px] text-muted">{note}</p>}
        {hasPlayers && (
          <div className="relative flex flex-wrap items-center gap-1.5">
            <Pill on={withFrame} onClick={() => onWithFrame(!withFrame)} tip={FRAME_TIP}>
              Freeze Frame Data
            </Pill>
            {withFrame && (
              <div role="group" aria-label="Feature drawings" className="contents">
                {LAYER_LABELS.map(([l, label]) => (
                  <Pill key={l} on={layers[l]} onClick={() => onToggleLayer(l)} tip={LAYER_TIPS[l]}>
                    {label}
                  </Pill>
                ))}
              </div>
            )}
            <PillHelp layers={withFrame} />
          </div>
        )}
      </div>
    </div>
  )
}

/** A pill that turns on and off: green when on. Its tip shows above it on hover or focus, not on a phone. */
function Pill({ on, onClick, tip, children }: { on: boolean; onClick: () => void; tip: string; children: ReactNode }) {
  const id = useId()
  // The tip opens to the right of the pill, or to its left when that would
  // run past the edge of the pitch part.
  const [flip, setFlip] = useState(false)
  const place = (el: HTMLElement) => {
    const box = el.closest('[data-tip-bounds]') ?? document.documentElement
    setFlip(el.getBoundingClientRect().left + 270 > box.getBoundingClientRect().right)
  }
  return (
    <span className="group relative inline-flex" onPointerEnter={(e) => place(e.currentTarget)} onFocus={(e) => place(e.currentTarget)}>
      <button
        type="button"
        aria-pressed={on}
        aria-describedby={id}
        onClick={onClick}
        className={`inline-flex h-[32px] items-center rounded-full border px-3 text-[13px] font-semibold transition-colors ${
          on ? 'border-grass bg-grass text-chalk' : 'border-line bg-card text-ink-soft hover:border-ink/40'
        }`}
      >
        {children}
      </button>
      <span
        id={id}
        role="tooltip"
        className={`${TOOLTIP_CLASS} pointer-events-none absolute bottom-[calc(100%+8px)] z-30 hidden w-[min(260px,80vw)] md:group-focus-within:block md:group-hover:block ${flip ? 'right-0' : 'left-0'}`}
      >
        {tip}
      </span>
    </span>
  )
}

/**
 * On a phone, one "?" after the pills says what each of them shows, on tap,
 * in place of a tip per pill. `layers`: whether the drawing pills are shown.
 */
function PillHelp({ layers }: { layers: boolean }) {
  // A tap toggles it (Safari doesn't focus a tapped button); leaving it closes it.
  const [open, setOpen] = useState(false)
  return (
    <span className="md:hidden" onBlur={() => setOpen(false)}>
      <button
        type="button"
        aria-label="What the pills show"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid size-8 place-items-center rounded-full border border-line bg-card font-display text-[15px] leading-none font-bold text-ink-soft"
      >
        ?
      </button>
      <dl
        role="tooltip"
        className={`${TOOLTIP_CLASS} pointer-events-none absolute inset-x-0 bottom-[calc(100%+8px)] z-30 m-0 flex-col gap-2 ${open ? 'flex' : 'hidden'}`}
      >
        {[['Freeze Frame Data', FRAME_TIP] as const, ...(layers ? LAYER_LABELS.map(([l, label]) => [label, LAYER_TIPS[l]] as const) : [])].map(
          ([label, tip]) => (
            <div key={label}>
              <dt className="font-semibold">{label}</dt>
              <dd className="m-0">{tip}</dd>
            </div>
          ),
        )}
      </dl>
    </span>
  )
}
