import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  GROUPS,
  GROUP_ORDER,
  MISSING,
  MODELS,
  featureCount,
  featureValue,
  modelXg,
  type FreezeLayer,
  type GroupId,
  type Model,
  type ModelId,
  type Prediction,
} from '../features'
import { featureFilter, type FieldKey } from '../filters'
import { hasPredictions } from '../db/duck'
import { playersInShot, predictionFor, prettyName } from '../queries'
import type { Player, Shot } from '../types'
import { FreezeFrame, FreezeFrameKey, frameAspect } from './FreezeFrame'
import { ballEndOf, ballFlight, speedKmh, YARD } from './ballFlight'
import { BallStats, GoalMouth } from './GoalMouth'
import { useIsPhone } from '../useIsPhone'

/**
 * The shot sheet: everything about one shot, sliding in from the right.
 *
 * The head is yellow for a goal and chalk for a miss, with the outcome and
 * StatsBomb's xG. It stays at the top while the body switches between two
 * pages:
 *
 *   Shot    (always, and first) the freeze frame with the ball's path, the
 *           goal from the front with the ball's height and the keeper, and a
 *           table of the shot's details. Detail rows with a filter icon
 *           filter the map by that value.
 *   Models  (only for shots in the modelling set) xG by model and the picked
 *           model's features. M1 is picked first.
 *
 * Minimising slides the sheet away and leaves the "Analyse shot" tab on the
 * right edge to bring it back.
 */

type Props = {
  shot: Shot
  /** The whole shots.parquet row, for looking features up by name. */
  row: Record<string, unknown>
  minimised: boolean
  onMinimise: () => void
  onRestore: () => void
  /** Switch the map's filter on this shot's value for a field, on or off. */
  onFilter: (field: FieldKey, value: string) => void
  /** Whether the map is already filtered on this value. */
  isFiltered: (field: FieldKey, value: string) => boolean
  /** The shots around this one, to step through, or null when it is alone. */
  nearby: Nearby | null
}

type Nearby = {
  index: number
  /** Whether each nearby shot went in, for the pips. */
  goals: boolean[]
  onStep: (delta: 1 | -1) => void
}

/** Decimal places for every xG value in the sheet. */
const XG_DIGITS = 4

/** The feature drawings shown when a shot opens. */
const DEFAULT_LAYERS: Record<FreezeLayer, boolean> = {
  pressure: true,
  nearest: true,
  lane: false,
  shadow: true,
  support: false,
  keeper: false,
}

/** The toggles under the pitch, one per feature drawing, in this order. */
const LAYER_LABELS: [FreezeLayer, string][] = [
  ['pressure', 'Pressure on the shooter'],
  ['nearest', 'Nearest defenders'],
  ['lane', 'Shooting lane'],
  ['shadow', 'Goal still open'],
  ['support', 'Teammates in support'],
  ['keeper', 'Line to the keeper'],
]

/** No drawings at all, for a shot with no feature picked. */
const NO_LAYERS: Record<FreezeLayer, boolean> = {
  pressure: false,
  nearest: false,
  lane: false,
  shadow: false,
  support: false,
  keeper: false,
}

export function ShotSheet({ shot, row, minimised, onMinimise, onRestore, onFilter, isFiltered, nearby }: Props) {
  const [chosen, setChosen] = useState<ModelId>('M1')
  const [page, setPage] = useState<'shot' | 'models'>('shot')
  const [layers, setLayers] = useState(DEFAULT_LAYERS)
  // Whether the Shot page shows the freeze frame's players and drawings.
  const [withFrame, setWithFrame] = useState(true)
  const toggleLayer = (l: FreezeLayer) => setLayers((cur) => ({ ...cur, [l]: !cur[l] }))
  const [players, setPlayers] = useState<Player[]>([])
  const [loading, setLoading] = useState(true)
  const [prediction, setPrediction] = useState<Prediction | null>(null)
  // On a phone the sheet fills the screen, and a model's features open as a
  // page of their own on top of it.
  const phone = useIsPhone()
  const [pushed, setPushed] = useState<ModelId | null>(null)
  const [pushedView, setPushedView] = useState<'features' | 'data'>('features')
  const asideRef = useRef<HTMLElement>(null)
  const outside = isOutsideModelSet(row)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    asideRef.current?.scrollTo({ top: 0 })
    setPage('shot')
    setPushed(null)
    setPrediction(null)
    setChosen('M1')
    predictionFor(shot.shot_id)
      .then((p) => {
        if (!cancelled) setPrediction(p)
      })
      .catch((err: unknown) => console.error('prediction query failed', err))
    playersInShot(shot.shot_id)
      .then((rows) => {
        if (!cancelled) setPlayers(rows)
      })
      .catch((err: unknown) => {
        // Logged rather than swallowed: an empty frame and a failed query
        // look the same on screen.
        console.error('freeze frame query failed', err)
        if (!cancelled) setPlayers([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [shot.shot_id])

  // Left and right step through the nearby shots, unless typing.
  useEffect(() => {
    if (minimised || !nearby) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      e.preventDefault()
      nearby.onStep(e.key === 'ArrowLeft' ? -1 : 1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [minimised, nearby])

  // Escape minimises, like clicking the backdrop.
  useEffect(() => {
    if (minimised) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (pushed) setPushed(null)
      else onMinimise()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [minimised, onMinimise, pushed])

  const goal = shot.goal === 1
  const modelId = chosen
  const model = MODELS[modelId]
  const showModels = !outside && page === 'models'

  const chips: Chip[] = [
    { label: 'Player', field: 'player', value: shot.player_name, shown: shot.player_name },
    { label: 'Team', field: 'team', value: shot.team, shown: shot.team },
    ...(shot.competition_name
      ? [{ label: 'Competition', field: 'competition' as const, value: shot.competition_name, shown: prettyName(shot.competition_name) }]
      : []),
    ...(shot.season_name ? [{ label: 'Season', field: 'season' as const, value: shot.season_name, shown: shot.season_name }] : []),
    { label: 'Minute', field: 'minute', value: String(shot.minute), shown: `${shot.minute}'` },
    { label: 'Body part', field: 'bodyPart', value: shot.body_part, shown: shot.body_part },
    ...(shot.play_pattern
      ? [{ label: 'Play pattern', field: 'playPattern' as const, value: shot.play_pattern, shown: shot.play_pattern }]
      : []),
  ]

  return (
    <>
      <div
        aria-hidden={minimised}
        className="fixed inset-0 z-50 flex justify-end"
        style={{
          visibility: minimised ? 'hidden' : 'visible',
          pointerEvents: minimised ? 'none' : 'auto',
          transition: `visibility 0s linear ${minimised ? '.25s' : '0s'}`,
        }}
      >
        <button
          type="button"
          onClick={onMinimise}
          aria-label="Minimise the shot panel"
          tabIndex={-1}
          className="slide absolute inset-0 border-0 bg-grass-deep/50 p-0"
          style={{ opacity: minimised ? 0 : 1 }}
        />
        <aside
          ref={asideRef}
          role="dialog"
          aria-modal="true"
          aria-label="Shot details"
          className={`slide relative flex h-full flex-col bg-chalk text-ink ${
            phone
              ? 'w-full overflow-hidden'
              : 'sheet w-[min(1280px,100%)] overflow-hidden shadow-[-12px_0_32px_rgba(0,0,0,0.25)]'
          }`}
          style={{ transform: minimised ? (phone ? 'translateY(105%)' : 'translateX(105%)') : 'none' }}
        >
          {phone && pushed && (
            <PushedModel
              shot={shot}
              row={row}
              model={MODELS[pushed]}
              prediction={prediction}
              view={pushedView}
              onView={setPushedView}
              onBack={() => setPushed(null)}
              filterBy={{ onFilter, isFiltered }}
            />
          )}
          {phone && (
            <TopBar
              title="Analyse shot"
              button={
                <IconButton label="Close the shot panel" onClick={onMinimise}>
                  <path d="M6 6l12 12M18 6L6 18" />
                </IconButton>
              }
            />
          )}
          <div className={phone ? 'no-scrollbar min-h-0 flex-1 overflow-y-auto' : 'contents'} hidden={phone && !!pushed}>
          <div
            className="sticky top-0 z-20 flex flex-none flex-col gap-3 border-b border-line px-4 py-4 md:px-6 md:py-5"
            style={{ background: goal ? 'var(--color-yellow)' : 'var(--color-chalk-dim)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h2 className="m-0 font-display text-[40px] leading-none font-bold md:text-[52px]">{shot.outcome}</h2>
                  <span className="inline-flex items-baseline gap-1.5" title="StatsBomb's own xG for this shot">
                    <span className="text-[12px] font-semibold text-ink-soft">StatsBomb xG</span>
                    <span className="num font-display text-[17px] leading-none font-bold md:text-[19px]">
                      {shot.statsbomb_xg != null ? shot.statsbomb_xg.toFixed(XG_DIGITS) : MISSING}
                    </span>
                  </span>
                </div>
                <span className="text-[14px] text-ink-soft">
                  {shot.player_name}, {shot.team}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1 max-md:hidden">
                {/* One button: it minimises to the "Analyse shot" tab, as
                    clicking anywhere outside the sheet does. */}
                <IconButton label="Minimise the shot panel" onClick={onMinimise}>
                  <path d="M6 6l12 12M18 6L6 18" />
                </IconButton>
              </div>
            </div>
            {nearby && <NearbyStepper nearby={nearby} phone={phone} />}
          </div>

          {/* The page switch sits in the body, so the head is the same height
              on both pages. Shots outside the modelling set have no Models page. */}
          {!outside && (
            <div className="flex flex-none px-4 pt-4 md:px-6">
              <div role="tablist" aria-label="Pages" className="flex gap-1 rounded-lg bg-rule p-[3px]">
                {(
                  [
                    ['shot', 'Shot'],
                    ['models', 'Models'],
                  ] as const
                ).map(([p, label]) => (
                  <button
                    key={p}
                    type="button"
                    role="tab"
                    aria-selected={page === p}
                    onClick={() => {
                      setPage(p)
                      setPushed(null)
                      asideRef.current?.scrollTo({ top: 0 })
                    }}
                    className={`rounded-md px-5 py-[7px] text-[14px] font-semibold ${
                      page === p ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.12)]' : 'text-ink-soft'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* On a desktop the sheet never scrolls: each page fills the space
              under the header, and only the panels inside it scroll. On a
              phone the whole page scrolls, with no visible bar. */}
          {showModels ? (
            phone ? (
              <div className="px-4 pt-4 pb-6">
                <ModelList
                  shot={shot}
                  prediction={prediction}
                  excludedReason={typeof row.excluded_reason === 'string' ? row.excluded_reason : null}
                  selected={modelId}
                  onSelect={setChosen}
                  onOpen={(id) => {
                    setChosen(id)
                    setPushedView('features')
                    setPushed(id)
                  }}
                />
              </div>
            ) : (
              <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(300px,380px)] gap-5 px-6 py-4">
                <FeaturePanel model={model} row={row} className="thin-scroll min-h-0 overflow-y-auto" filterBy={{ onFilter, isFiltered }} />
                <div className="thin-scroll min-h-0 overflow-y-auto pr-1">
                  <ModelList
                    shot={shot}
                    prediction={prediction}
                    excludedReason={typeof row.excluded_reason === 'string' ? row.excluded_reason : null}
                    selected={modelId}
                    onSelect={setChosen}
                  />
                </div>
              </div>
            )
          ) : phone ? (
            <div className="flex flex-col gap-4 px-4 pt-4 pb-6">
              <PitchPart shot={shot} players={players} loading={loading} layers={layers} onToggleLayer={toggleLayer} withFrame={withFrame} onWithFrame={setWithFrame} />
              <BallPart shot={shot} />
              <ShotDetails shot={shot} row={row} chips={chips} onFilter={onFilter} isFiltered={isFiltered} />
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(320px,380px)] gap-5 px-6 py-4">
              <PitchPart shot={shot} players={players} loading={loading} layers={layers} onToggleLayer={toggleLayer} withFrame={withFrame} onWithFrame={setWithFrame} fit />
              <div className="thin-scroll flex min-h-0 flex-col gap-3 overflow-y-auto pr-1">
                <BallPart shot={shot} />
                <ShotDetails shot={shot} row={row} chips={chips} onFilter={onFilter} isFiltered={isFiltered} oneColumn />
              </div>
            </div>
          )}
          </div>
        </aside>
      </div>

      {minimised && (
        <button
          type="button"
          onClick={onRestore}
          aria-label={`Analyse shot: reopen the panel for ${shot.player_name}'s shot`}
          className={`tab fixed top-1/2 right-0 z-[55] flex min-h-[230px] w-14 -translate-y-1/2 flex-col items-center justify-center gap-3.5 rounded-l-[14px] border-0 py-4 text-ink shadow-[-6px_0_20px_rgba(6,20,11,0.3)] ${
            goal ? '' : 'miss'
          }`}
          style={{ background: goal ? 'var(--color-yellow)' : 'var(--color-chalk)' }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
          <span className="rotate-180 font-display text-[22px] font-bold tracking-[0.04em] whitespace-nowrap uppercase [writing-mode:vertical-rl]">
            Analyse shot
          </span>
        </button>
      )}
    </>
  )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="chalk-btn grid size-10 shrink-0 place-items-center bg-transparent"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  )
}

type Chip = { label: string; field: FieldKey; value: string; shown: string }

/**
 * The shot's details as a table, under the pitch. The first rows filter the
 * map by this shot's value; the rest are StatsBomb's other fields.
 */
function ShotDetails({
  shot,
  row,
  chips,
  onFilter,
  isFiltered,
  oneColumn = false,
}: {
  shot: Shot
  row: Record<string, unknown>
  chips: Chip[]
  onFilter: (field: FieldKey, value: string) => void
  isFiltered: (field: FieldKey, value: string) => boolean
  /** One column, for the narrow side panel. */
  oneColumn?: boolean
}) {
  const fields: [string, unknown][] = [
    ['Shot type', shot.shot_type],
    ['Technique', row.technique],
    ['Under pressure', row.under_pressure],
    ['Distance to goal (yards)', row.DistToGoal],
    ['Distance to keeper (yards)', row.DistToKeeper],
    ['Goalkeeper', shot.goalkeeper_name],
    ['Ended at (x, y)', shot.end_x != null && shot.end_y != null ? `${shot.end_x.toFixed(1)}, ${shot.end_y.toFixed(1)}` : null],
  ]
  const cell = 'flex min-h-11 items-center justify-between gap-3 border-b border-rule px-3.5 py-2'
  return (
    <section aria-label="Shot details" className="overflow-hidden rounded-[10px] border border-line bg-white">
      <div className="border-b border-line px-3.5 py-2.5 font-display text-[19px] font-bold">Shot details</div>
      <div
        className={
          oneColumn
            ? 'grid grid-cols-1 [&>*:last-child]:border-b-0'
            : 'grid grid-cols-1 sm:grid-cols-2 sm:[&>*:nth-child(odd)]:border-r sm:[&>*:nth-child(odd)]:border-r-rule'
        }
      >
        {chips.map((c) => {
          // Each row switches its filter on the map; the funnel fills in
          // while it is on. The filter panel stays closed.
          const on = isFiltered(c.field, c.value)
          return (
            <button
              key={c.label}
              type="button"
              aria-pressed={on}
              onClick={() => onFilter(c.field, c.value)}
              title={on ? `Stop filtering the map by ${c.shown}` : `Filter the map by ${c.shown}`}
              className={`${cell} text-left text-ink ${on ? 'bg-yellow-soft' : 'bg-transparent hover:bg-yellow-soft/60'}`}
            >
              <span className="text-[13px] text-muted">{c.label}</span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-[14px] font-semibold">{c.shown}</span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill={on ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className={`shrink-0 ${on ? 'text-ink' : 'text-muted'}`}
                >
                  <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" />
                </svg>
              </span>
            </button>
          )
        })}
        {fields.map(([label, value]) => (
          <div key={label} className={cell}>
            <span className="text-[13px] text-muted">{label}</span>
            <span className="text-right text-[14px] font-semibold">{formatField(value)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

/** The shot's own StatsBomb fields, as recorded. */
function ShotData({ row, shot }: { row: Record<string, unknown>; shot: Shot }) {
  const fields: [string, unknown][] = [
    ['Outcome', shot.outcome],
    ['Minute', shot.minute],
    ['Shot type', shot.shot_type],
    ['Body part', shot.body_part],
    ['Technique', row.technique],
    ['Play pattern', shot.play_pattern],
    ['Under pressure', row.under_pressure],
    ['Counterpress', row.counterpress],
    ['Distance to goal (yards)', row.DistToGoal],
    ['Distance to keeper (yards)', row.DistToKeeper],
    ['Ended at (x, y)', shot.end_x != null && shot.end_y != null ? `${shot.end_x.toFixed(1)}, ${shot.end_y.toFixed(1)}` : null],
    ['Height where it ended (m)', shot.end_z != null ? shot.end_z * YARD : null],
    ['Ball speed (km/h)', speedKmh(shot.ball_speed)],
    ['Goalkeeper', shot.goalkeeper_name],
  ]
  return (
    <dl
      aria-label="Shot data"
      className="m-0 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-6 gap-y-0 overflow-hidden rounded-xl border border-line bg-white p-1"
    >
      {fields.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-3 border-b border-rule px-3 py-2.5 last:border-b-0">
          <dt className="text-[13px] text-muted">{label}</dt>
          <dd className="m-0 text-right text-[14px] font-semibold">{formatField(value)}</dd>
        </div>
      ))}
    </dl>
  )
}

function formatField(value: unknown): string {
  if (value == null || value === '') return MISSING
  if (value === true || value === 'true') return 'Yes'
  if (value === false || value === 'false') return 'No'
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2)
  return String(value)
}

/** True only when shots.parquet says the shot is outside the modelling set. */
function isOutsideModelSet(row: Record<string, unknown>): boolean {
  return row.in_model_set === false || row.in_model_set === 'false'
}

/**
 * The Shot page's pitch: the freeze frame with every player and the ball's
 * path, its key, and a toggle for each feature drawing. With `fit` the frame
 * grows to fill the space it is given without overflowing it.
 */
function PitchPart({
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
  else if (!players.length) note = 'The freeze frame came back empty for this shot.'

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
                  [true, 'With freeze frame'],
                  [false, 'Without'],
                ] as const
              ).map(([on, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={withFrame === on}
                  onClick={() => onWithFrame(on)}
                  className={`rounded-md px-3 py-[6px] text-[13px] font-semibold ${
                    withFrame === on ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.12)]' : 'text-ink-soft'
                  }`}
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
                      layers[l] ? 'border-ink bg-ink text-chalk' : 'border-line bg-white text-ink-soft hover:border-ink/40'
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

/** The goal from the front and the ball's numbers. */
function BallPart({ shot }: { shot: Shot }) {
  if (shot.x == null || shot.y == null) return null
  const ball = ballEndOf(shot)
  if (!ball) return null
  const flight = ballFlight(shot.x, shot.y, ball)
  return (
    <div className="flex flex-col gap-2">
      <GoalMouth flight={flight} />
      <BallStats flight={flight} />
    </div>
  )
}

type FilterBy = {
  onFilter: (field: FieldKey, value: string) => void
  isFiltered: (field: FieldKey, value: string) => boolean
}

function FeaturePanel({
  model,
  row,
  className = '',
  filterBy,
}: {
  model: Model
  row: Record<string, unknown>
  className?: string
  filterBy?: FilterBy
}) {
  return (
    <div
      role="region"
      aria-label="Model features for this shot"
      tabIndex={0}
      className={`flex flex-col rounded-[10px] border border-line bg-white ${className}`}
    >
      <div className="sticky top-0 z-[2] flex flex-col gap-0.5 border-b border-line bg-white px-3.5 py-2.5">
        <span className="font-display text-[19px] font-bold">{model.id}</span>
        <span className="text-[12px] text-muted">
          {model.name}: {featureCount(model)} features
        </span>
      </div>
      {GROUP_ORDER.map((gid) => (
        <FeatureGroup
          key={gid}
          id={gid}
          used={model.groups.includes(gid)}
          row={row}
          layers={NO_LAYERS}
          withFrame={false}
          onToggleLayer={() => {}}
          filterBy={filterBy}
        />
      ))}
      <span className="px-3.5 pt-2 pb-3.5 text-[12px] leading-normal text-muted">
        "{MISSING}" means the value isn't in the data yet.
      </span>
    </div>
  )
}

function FeatureGroup({
  id,
  used,
  row,
  layers,
  withFrame,
  onToggleLayer,
  stickyTop = 58,
  filterBy,
}: {
  id: GroupId
  used: boolean
  row: Record<string, unknown>
  layers: Record<FreezeLayer, boolean>
  withFrame: boolean
  onToggleLayer: (l: FreezeLayer) => void
  /** Where the group's heading sticks, below any heading above it. */
  stickyTop?: number
  /** Clicking a feature filters the map by this shot's value of it. */
  filterBy?: FilterBy
}) {
  const g = GROUPS[id]
  return (
    <div className="flex flex-col" style={{ opacity: used ? 1 : 0.5 }}>
      <div
        className="sticky z-[1] flex items-center gap-2 bg-white px-3.5 pt-2.5 pb-1.5"
        style={{ top: stickyTop, borderLeft: `4px solid ${g.colour}` }}
      >
        <span className="font-display text-[17px] font-bold">{g.label}</span>
        <span className="text-[12px] text-muted">
          {used ? `${g.features.length} features${g.usesFreezeFrame ? ', freeze frame' : ''}` : 'not used by this model'}
        </span>
      </div>
      {used && (
        <div className="flex flex-col pr-2 pb-1.5 pl-1" style={{ borderLeft: `4px solid ${g.colour}` }}>
          {g.features.map((f) => {
            const value = featureValue(f, row)
            const has = value !== MISSING
            const layer = withFrame ? f.layer : undefined
            const on = !!(layer && layers[layer])
            const by = !layer && filterBy && has ? featureFilter(f, row) : null
            if (by && filterBy) {
              const filtering = filterBy.isFiltered(by.field, by.value)
              return (
                <button
                  key={f.name}
                  type="button"
                  aria-pressed={filtering}
                  onClick={() => filterBy.onFilter(by.field, by.value)}
                  title={`${f.description} ${filtering ? 'Click to stop filtering the map by it.' : 'Click to filter the map by this value.'}`}
                  className={`group/f my-px flex items-center justify-between gap-2.5 rounded-md px-2 py-[5px] text-left text-ink ${
                    filtering ? 'bg-yellow-soft' : 'hover:bg-yellow-soft/60'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span aria-hidden="true" className="size-2 shrink-0" />
                    <span className="truncate font-mono text-[12px]">{f.name}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="num text-[13px] font-semibold whitespace-nowrap">{value}</span>
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill={filtering ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className={`shrink-0 ${filtering ? 'text-ink' : 'text-faint group-hover/f:text-muted'}`}
                    >
                      <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" />
                    </svg>
                  </span>
                </button>
              )
            }
            return (
              <button
                key={f.name}
                type="button"
                disabled={!layer}
                aria-pressed={layer ? on : undefined}
                onClick={() => layer && onToggleLayer(layer)}
                title={layer ? `${f.description} Drawn on the freeze frame: click to switch it.` : f.description}
                className="my-px flex items-center justify-between gap-2.5 rounded-md border px-2 py-[5px] text-left text-ink"
                style={{ borderColor: on ? 'var(--color-yellow)' : 'transparent', background: on ? '#fff9df' : 'transparent' }}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: layer ? (on ? 'var(--color-yellow)' : '#f1e3a3') : 'transparent' }}
                  />
                  <span className="truncate font-mono text-[12px]">{f.name}</span>
                </span>
                <span className={`num text-[13px] font-semibold whitespace-nowrap ${has ? '' : 'text-faint'}`}>{value}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** "xG by model": StatsBomb's benchmark, then M1 to M5. */
function ModelList({
  shot,
  prediction,
  excludedReason,
  selected,
  onSelect,
  onOpen,
}: {
  shot: Shot
  prediction: Prediction | null
  /** Why the shot is outside the modelling set, from shots.parquet. */
  excludedReason: string | null
  selected: ModelId
  onSelect: (id: ModelId) => void
  /** On a phone: open the model's own page instead of picking it in place. */
  onOpen?: (id: ModelId) => void
}) {
  const goal = shot.goal === 1
  const groups: { name: string; ids: ModelId[] }[] = [
    { name: 'Without freeze frame', ids: ['M1', 'M3'] },
    { name: 'With freeze frame', ids: ['M2', 'M4', 'M5'] },
  ]
  const anyLoaded = (['M1', 'M2', 'M3', 'M4', 'M5'] as ModelId[]).some((id) => modelXg(id, prediction).value != null)
  const train = prediction?.set === 'train'
  const hasOof = modelXg('M5', prediction).outOfFold

  return (
    <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
      <span className="font-display text-[22px] font-bold">xG by model</span>

      <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[12px] text-ink-soft">
        {GROUP_ORDER.map((g) => (
          <span key={g} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2 w-3 rounded-[2px]" style={{ background: GROUPS[g].colour }} />
            {GROUPS[g].label}
            {GROUPS[g].usesFreezeFrame ? ' (freeze frame)' : ''}
          </span>
        ))}
      </div>

      {!anyLoaded && (
        <p className="m-0 rounded-lg border border-dashed border-[#c9d6cc] bg-yellow-soft/60 px-3 py-2 text-[13px] leading-snug text-yellow-ink">
          {hasPredictions ? (
            <>
              <strong>No model xG.</strong> This shot isn't in the modelling set
              {excludedReason ? ` (${excludedReason.toLowerCase()})` : ''}, so M1 to M5 have no prediction for it.
              Pick a model to see its features.
            </>
          ) : (
            <>
              <strong>Placeholder.</strong> Model xG for M1 to M5 will appear here once the predictions are loaded.
              Pick a model to see its features.
            </>
          )}
        </p>
      )}
      {anyLoaded && (
        <p className="m-0 text-[12px] leading-snug text-muted">
          XGBoost values, with the logistic regression beside them.{' '}
          {!train
            ? 'This is a test shot, so none of the models saw it while fitting.'
            : hasOof
              ? 'This is a training shot: M5 shows its out-of-fold value, and the others saw this shot while fitting.'
              : 'This is a training shot, so every model saw it while fitting. Its xG is likely a little optimistic.'}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-ink-soft">StatsBomb</span>
        <XgRow
          label="StatsBomb xG"
          sub="Benchmark, method not published"
          value={shot.statsbomb_xg}
          goal={goal}
          segments={[{ flex: 1, bg: 'repeating-linear-gradient(90deg,#c9d6cc 0 4px,transparent 4px 8px)' }]}
        />
      </div>

      {groups.map((grp) => (
        <div key={grp.name} className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-ink-soft">{grp.name}</span>
          {grp.ids.map((id) => {
            const m = MODELS[id]
            const xg = modelXg(id, prediction)
            const extra = [
              xg.logistic != null ? `logistic ${xg.logistic.toFixed(XG_DIGITS)}` : null,
              xg.outOfFold ? 'out-of-fold' : xg.inSample ? 'seen in training' : null,
            ].filter(Boolean)
            return (
              <XgRow
                key={id}
                label={m.id}
                sub={[`${m.groups.join(' + ')}, ${featureCount(m)} features`, ...extra].join(' · ')}
                value={xg.value}
                goal={goal}
                selected={!onOpen && selected === id}
                chevron={!!onOpen}
                onClick={() => (onOpen ? onOpen(id) : onSelect(id))}
                segments={GROUP_ORDER.map((g) => ({
                  flex: GROUPS[g].features.length,
                  bg: m.groups.includes(g) ? GROUPS[g].colour : 'var(--color-rule)',
                }))}
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}

function XgRow({
  label,
  sub,
  value,
  goal,
  selected,
  chevron,
  onClick,
  segments,
}: {
  label: string
  sub: string
  value: number | null
  goal: boolean
  selected?: boolean
  /** Show an arrow: the row opens a page rather than picking in place. */
  chevron?: boolean
  onClick?: () => void
  segments: { flex: number; bg: string }[]
}) {
  const has = value != null
  const result = goal ? 1 : 0
  const body = (
    <>
      <span className="flex flex-col gap-px">
        <span className="text-[14px] font-semibold">{label}</span>
        <span className="text-[12px] text-muted">{sub}</span>
      </span>
      <span className={`num text-[14px] font-bold ${has ? '' : 'text-faint'}`}>
        {has ? value.toFixed(XG_DIGITS) : MISSING}
      </span>
      {chevron && (
        <span aria-hidden="true" className="row-span-3 grid place-items-center self-center text-muted">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </span>
      )}
      <span aria-hidden="true" className="col-span-2 flex h-1.5 gap-0.5">
        {segments.map((s, i) => (
          <span key={i} className="rounded-[2px]" style={{ flex: `${s.flex} 1 0`, background: s.bg }} />
        ))}
      </span>
      <span
        aria-hidden="true"
        className="relative col-span-2 h-2 rounded-full"
        style={{
          background: has ? '#dfe7e1' : 'repeating-linear-gradient(90deg,#dfe7e1 0 6px,transparent 6px 10px)',
        }}
      >
        {has && (
          <>
            <span
              className="absolute inset-y-0 rounded-full bg-grass/30"
              style={{ left: `${Math.min(value, result) * 100}%`, width: `${Math.abs(result - value) * 100}%` }}
            />
            <span
              className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-chalk bg-ink"
              style={{ left: `${value * 100}%` }}
            />
          </>
        )}
        <span
          className="absolute -top-1 -bottom-1 -ml-[1.5px] w-[3px] rounded-[2px] bg-[#e0a800]"
          style={{ left: goal ? '100%' : '0%' }}
        />
      </span>
    </>
  )
  const cls = `grid ${
    chevron ? 'grid-cols-[minmax(0,1fr)_auto_20px]' : 'grid-cols-[minmax(0,1fr)_auto]'
  } min-h-14 items-center gap-x-2.5 gap-y-1.5 rounded-lg border-2 px-2.5 py-2 text-left text-ink`
  if (!onClick) {
    // The benchmark is shown for comparison only and cannot be picked.
    return (
      <div className={cls} style={{ background: 'var(--color-chalk)', borderColor: 'var(--color-rule)' }}>
        {body}
      </div>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={chevron ? undefined : selected}
      aria-label={chevron ? `${label}, xG ${has ? value.toFixed(XG_DIGITS) : 'not available'}. Show its features` : undefined}
      className={cls}
      style={{ background: selected ? '#ffffff' : 'transparent', borderColor: selected ? 'var(--color-ink)' : '#dfe7e1' }}
    >
      {body}
    </button>
  )
}

/** The chalk bar across the top of the phone sheet, with a yellow rule under it. */
function TopBar({ title, button }: { title: string; button: React.ReactNode }) {
  return (
    <div className="flex flex-none items-center gap-1 border-b-[3px] border-yellow bg-chalk p-1 text-ink">
      {button}
      <span className="min-w-0 flex-1 truncate font-display text-[22px] font-bold">{title}</span>
    </div>
  )
}

/**
 * On a phone: one model's page, pushed over the shot. Its features group by
 * group with this shot's values, or the shot's StatsBomb data.
 */
function PushedModel({
  shot,
  row,
  model,
  prediction,
  view,
  onView,
  onBack,
  filterBy,
}: {
  filterBy?: FilterBy
  shot: Shot
  row: Record<string, unknown>
  model: Model
  prediction: Prediction | null
  view: 'features' | 'data'
  onView: (v: 'features' | 'data') => void
  onBack: () => void
}) {
  const backRef = useRef<HTMLButtonElement>(null)
  useEffect(() => backRef.current?.focus(), [])
  const xg = modelXg(model.id, prediction)
  const noLayers = NO_LAYERS

  return (
    <div className="sheet absolute inset-0 z-[5] flex flex-col bg-chalk">
      <TopBar
        title={model.id}
        button={
          <button
            ref={backRef}
            type="button"
            onClick={onBack}
            aria-label="Back to the shot"
            className="chalk-btn grid size-11 shrink-0 place-items-center rounded-[10px] bg-transparent"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-2.5 border-b border-line px-4 py-3">
          <div className="flex items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="font-display text-[26px] leading-none font-bold">{model.id}</span>
              <span className="text-[13px] text-muted">
                {model.name}: {featureCount(model)} features · {shot.player_name}, {shot.minute}'
              </span>
            </div>
            <span className={`num font-display text-[30px] leading-none font-bold ${xg.value == null ? 'text-faint' : ''}`}>
              {xg.value != null ? xg.value.toFixed(XG_DIGITS) : MISSING}
            </span>
          </div>
          <div role="tablist" aria-label="Show" className="flex gap-1 rounded-lg bg-rule p-[3px]">
            {(
              [
                ['features', 'Model features'],
                ['data', 'Shot data'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => onView(v)}
                className={`h-9 flex-1 rounded-md text-[14px] font-semibold ${
                  view === v ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.12)]' : 'text-ink-soft'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="px-4 pt-3 pb-6">
          {view === 'features' ? (
            <div className="overflow-hidden rounded-[10px] border border-line bg-white">
              {GROUP_ORDER.map((gid) => (
                <FeatureGroup
                  key={gid}
                  id={gid}
                  used={model.groups.includes(gid)}
                  row={row}
                  layers={noLayers}
                  withFrame={false}
                  onToggleLayer={() => {}}
                  stickyTop={0}
                  filterBy={filterBy}
                />
              ))}
            </div>
          ) : (
            <ShotData row={row} shot={shot} />
          )}
        </div>
      </div>
    </div>
  )
}

/** Previous and next through the shots around this one. */
function NearbyStepper({ nearby, phone }: { nearby: Nearby; phone: boolean }) {
  const total = nearby.goals.length
  const button = (delta: 1 | -1, label: string, d: string) => (
    <button
      type="button"
      onClick={() => nearby.onStep(delta)}
      aria-label={label}
      className="chip grid size-11 flex-none place-items-center rounded-[10px] border border-ink/25 bg-white/70 text-ink"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={d} />
      </svg>
    </button>
  )
  return (
    <div role="group" aria-label="Nearby shots" className="flex items-center gap-2.5 rounded-xl bg-white/45 px-2.5 py-2">
      {button(-1, 'Previous nearby shot', 'M15 6l-6 6 6 6')}
      <div className={`flex min-w-0 flex-1 flex-col gap-1 ${phone ? 'items-center' : 'items-start'}`}>
        <span aria-live="polite" className="text-[14px] font-semibold">
          Nearby shot {nearby.index + 1} of {total.toLocaleString()}
        </span>
        {!phone && total <= 24 && (
          <span aria-hidden="true" className="flex items-center gap-1">
            {nearby.goals.map((g, i) => (
              <span
                key={i}
                className="h-2 rounded-full"
                style={{
                  width: i === nearby.index ? 18 : 8,
                  background: i === nearby.index ? 'var(--color-ink)' : g ? '#e0a800' : 'rgba(18,58,36,0.25)',
                }}
              />
            ))}
          </span>
        )}
      </div>
      {button(1, 'Next nearby shot', 'M9 6l6 6-6 6')}
    </div>
  )
}
