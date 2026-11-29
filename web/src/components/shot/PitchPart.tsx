import { useLayoutEffect, useRef, useState } from 'react'
import type { FreezeLayer } from '../../features'
import type { Player, Shot } from '../../types'
import { FreezeFrame, FreezeFrameKey, frameAspect } from './FreezeFrame'
import { ballEndOf, ballFlight } from './ballFlight'
import { LAYER_LABELS, NO_LAYERS, chalkTab } from './sheetParts'

/**
 * The Shot page's pitch: the freeze frame with every player and the ball's
 * path, its key, and a toggle for each feature drawing. With `fit` the frame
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

  // With `fit`, the frame is as large as the column allows once the key and
  // toggles under it have their room, so they sit right under the pitch.
  useLayoutEffect(() => {
    if (!fit) return
    const col = colRef.current
    const controls = controlsRef.current
    if (!col || !controls) return
    const measure = () =>
      setFitWidth(Math.floor(Math.min(col.clientWidth, (col.clientHeight - controls.offsetHeight) * aspect)))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(col)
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
    <div ref={colRef} className={fit ? 'flex h-full min-h-0 flex-col items-center' : 'flex flex-col'}>
      {fit ? <div style={{ width: fitWidth }}>{frame}</div> : frame}
      <div ref={controlsRef} className="flex w-full flex-none flex-col gap-2 pt-2" style={fit ? { maxWidth: Math.max(fitWidth, 480) } : undefined}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FreezeFrameKey
            players={showFrame}
            open={showFrame && layers.shadow}
            path={flight ? (flight.goal ? 'goal' : 'miss') : null}
          />
          {shot.goalkeeper_name && showFrame && (
            <span className="text-[13px] text-ink-soft">
              Goalkeeper <strong className="text-ink">{shot.goalkeeper_name}</strong>
            </span>
          )}
        </div>
        {note && <p className="m-0 text-[13px] text-muted">{note}</p>}
        {hasPlayers && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div role="group" aria-label="Freeze frame" className="flex gap-1 rounded-lg bg-rule p-[3px]">
              {(
                [
                  [true, 'Freeze Frame Data'],
                  [false, 'Only Shot Data'],
                ] as const
              ).map(([on, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={withFrame === on}
                  onClick={() => onWithFrame(on)}
                  className={`px-4 ${chalkTab(withFrame === on)}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {withFrame && (
              <div role="group" aria-label="Feature drawings" className="flex flex-wrap gap-1.5">
                {LAYER_LABELS.map(([l, label]) => (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={layers[l]}
                    onClick={() => onToggleLayer(l)}
                    className={`inline-flex h-[32px] items-center rounded-full border px-3 text-[13px] font-semibold transition-colors ${
                      layers[l] ? 'border-ink bg-ink text-chalk' : 'border-line bg-card text-ink-soft hover:border-ink/40'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
