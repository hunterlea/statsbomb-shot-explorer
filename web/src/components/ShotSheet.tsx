import { useEffect, useRef, useState } from 'react'
import {
  GROUPS,
  GROUP_ORDER,
  MISSING,
  MODELS,
  featureCount,
  featureValue,
  modelXg,
  usesFreezeFrame,
  type FreezeLayer,
  type GroupId,
  type Model,
  type ModelId,
  type Prediction,
} from '../features'
import type { FieldKey } from '../filters'
import { hasPredictions } from '../db/duck'
import { playersInShot, predictionFor, prettyName } from '../queries'
import type { Player, Shot } from '../types'
import { FreezeFrame, FreezeFrameKey } from './FreezeFrame'
import { useIsPhone } from '../useIsPhone'

/**
 * The shot sheet: everything about one shot, sliding in from the right.
 *
 * The head is yellow for a goal and chalk for a miss. Its chips filter the
 * map by a detail of this shot. Below that, the freeze frame and the features
 * of the model picked in "xG by model", group by group, with this shot's
 * values. Models that do not use the freeze frame (M1, M3) hide the other
 * players.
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

const DEFAULT_LAYERS: Record<FreezeLayer, boolean> = {
  pressure: true,
  nearest: true,
  lane: false,
  shadow: true,
  support: false,
  keeper: false,
}

/** No drawings at all, for a shot with no feature picked. */
const NO_LAYERS: Record<FreezeLayer, boolean> = {
  pressure: false,
  nearest: false,
  lane: false,
  shadow: false,
  support: false,
  keeper: false,
}

/** The model whose xG sits closest to what happened, if any has a value. */
function bestModelFor(goal: boolean, prediction: Prediction | null): ModelId | null {
  const outcome = goal ? 1 : 0
  let best: { id: ModelId; d: number } | null = null
  for (const id of ['M1', 'M2', 'M3', 'M4', 'M5'] as ModelId[]) {
    const value = modelXg(id, prediction).value
    if (value == null) continue
    const d = Math.abs(outcome - value)
    if (!best || d < best.d) best = { id, d }
  }
  return best?.id ?? null
}

export function ShotSheet({ shot, row, minimised, onMinimise, onRestore, onFilter, isFiltered, nearby }: Props) {
  // The model the reader picked. Until they pick one, the sheet shows the
  // best prediction, which is only known once the predictions load.
  const [chosen, setChosen] = useState<ModelId | null>(null)
  const [layers, setLayers] = useState(DEFAULT_LAYERS)
  const [players, setPlayers] = useState<Player[]>([])
  const [loading, setLoading] = useState(true)
  const [prediction, setPrediction] = useState<Prediction | null>(null)
  // For a shot outside the modelling set: its freeze frame or its StatsBomb data.
  const [view, setView] = useState<'frame' | 'data'>('frame')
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
    setView('frame')
    setPushed(null)
    setPrediction(null)
    setChosen(null)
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
  const modelId = chosen ?? bestModelFor(shot.goal === 1, prediction) ?? 'M5'
  const model = MODELS[modelId]
  const withFrame = usesFreezeFrame(model)
  const toggleLayer = (l: FreezeLayer) => setLayers((cur) => ({ ...cur, [l]: !cur[l] }))

  const chips: { label: string; field: FieldKey; value: string; shown: string }[] = [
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
              : 'sheet w-[min(920px,100%)] overflow-y-auto shadow-[-12px_0_32px_rgba(0,0,0,0.25)]'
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
          <div className={phone ? 'min-h-0 flex-1 overflow-y-auto' : 'contents'} hidden={phone && !!pushed}>
          <div
            className="flex flex-col gap-3 border-b border-line px-4 py-4 md:px-6 md:py-5"
            style={{ background: goal ? 'var(--color-yellow)' : 'var(--color-chalk-dim)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h2 className="m-0 font-display text-[40px] leading-none font-bold md:text-[52px]">{shot.outcome}</h2>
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
            <div role="group" aria-label="Filter by a detail of this shot" className="flex flex-wrap gap-1.5">
              {chips.map((c) => {
                // Each chip switches its filter on the map; the funnel fills in
                // while it is on. The filter panel stays closed.
                const on = isFiltered(c.field, c.value)
                return (
                  <button
                    key={c.label}
                    type="button"
                    aria-pressed={on}
                    className={`chip inline-flex h-[34px] items-center gap-1.5 rounded-full border px-3 text-[13px] text-ink ${
                      on ? 'border-ink bg-white' : 'border-ink/25 bg-white/65'
                    }`}
                    onClick={() => onFilter(c.field, c.value)}
                    title={on ? `Stop filtering the map by ${c.shown}` : `Filter the map by ${c.shown}`}
                  >
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill={on ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="flex-none"
                    >
                      <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" />
                    </svg>
                    <span className="text-muted">{c.label}</span>
                    <span className="font-semibold">{c.shown}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {outside ? (
            <OutsideBody
              shot={shot}
              row={row}
              view={shot.has_freeze_frame ? view : 'data'}
              onView={setView}
              frame={
                <FrameArea
                  shot={shot}
                  players={players}
                  loading={loading}
                  withFrame
                  model={model}
                  layers={NO_LAYERS}
                />
              }
            />
          ) : (
            <div className="flex flex-wrap items-start gap-5 px-4 pt-4 pb-6 md:px-5 md:pb-5">
            <div className="flex min-w-0 flex-[999_1_420px] flex-col gap-3">
              <FrameArea
                shot={shot}
                players={players}
                loading={loading}
                withFrame={withFrame}
                model={model}
                layers={layers}
              />
              {/* On a phone the features open from each model's arrow instead. */}
              {!phone && (
              <FeaturePanel
                model={model}
                row={row}
                layers={layers}
                withFrame={withFrame}
                onToggleLayer={toggleLayer}
              />
              )}
            </div>

            <ModelList
              shot={shot}
              prediction={prediction}
              excludedReason={typeof row.excluded_reason === 'string' ? row.excluded_reason : null}
              selected={modelId}
              onSelect={setChosen}
              onOpen={
                phone
                  ? (id) => {
                      setChosen(id)
                      setPushedView('features')
                      setPushed(id)
                    }
                  : undefined
              }
            />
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
          <span
            aria-hidden="true"
            className="grid size-[30px] place-items-center rounded-full border-[3px] border-ink bg-ink font-display text-[13px] font-bold"
            style={{ color: goal ? 'var(--color-yellow)' : 'var(--color-chalk)' }}
          >
            {shot.minute}'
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

/**
 * A shot outside the modelling set has no model xG, so the sheet shows only
 * StatsBomb's data for it. With a freeze frame, a toggle switches between the
 * frame and the standard shot data.
 */
function OutsideBody({
  shot,
  row,
  view,
  onView,
  frame,
}: {
  shot: Shot
  row: Record<string, unknown>
  view: 'frame' | 'data'
  onView: (v: 'frame' | 'data') => void
  frame: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-6 md:px-5 md:pb-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span className="text-[14px] font-semibold text-ink-soft">StatsBomb xG</span>
          <span className="num font-display text-[30px] leading-none font-bold">
            {shot.statsbomb_xg != null ? shot.statsbomb_xg.toFixed(XG_DIGITS) : MISSING}
          </span>
        </div>
        {shot.has_freeze_frame && (
          <div role="group" aria-label="What to show" className="flex gap-1 rounded-lg bg-rule p-[3px]">
            {(
              [
                ['frame', 'Freeze frame'],
                ['data', 'Shot data'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => onView(v)}
                className={`rounded-md px-3.5 py-[7px] text-[13px] font-semibold ${
                  view === v ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.12)]' : 'text-ink-soft'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      {view === 'frame' && shot.has_freeze_frame ? frame : <ShotData row={row} shot={shot} />}
    </div>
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

function FrameArea({
  shot,
  players,
  loading,
  withFrame,
  model,
  layers,
}: {
  shot: Shot
  players: Player[]
  loading: boolean
  withFrame: boolean
  model: Model
  layers: Record<FreezeLayer, boolean>
}) {
  if (shot.x == null || shot.y == null) {
    return <p className="text-[14px] text-muted">This shot has no recorded location.</p>
  }

  let note: string | null = null
  if (!withFrame) note = `${model.id} doesn't use the freeze frame, so the other players are hidden.`
  else if (!shot.has_freeze_frame) note = 'This shot has no freeze frame, so only the shooter is shown.'
  else if (loading) note = 'Loading the freeze frame...'
  else if (!players.length) note = 'The freeze frame came back empty for this shot.'

  // Stays in view while the feature list below scrolls, so picking a row
  // shows its drawing straight away.
  return (
    <div className="z-10 flex flex-col gap-2 bg-chalk pb-1 md:sticky md:top-0 md:pt-4 md:-mt-4">
      <FreezeFrame shotX={shot.x} shotY={shot.y} players={players} showPlayers={withFrame} layers={layers} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {withFrame && players.length > 0 ? <FreezeFrameKey /> : <span />}
        {shot.goalkeeper_name && withFrame && (
          <span className="text-[13px] text-ink-soft">
            Goalkeeper <strong className="text-ink">{shot.goalkeeper_name}</strong>
          </span>
        )}
      </div>
      {note && <p className="m-0 text-[13px] text-muted">{note}</p>}
    </div>
  )
}

function FeaturePanel({
  model,
  row,
  layers,
  withFrame,
  onToggleLayer,
}: {
  model: Model
  row: Record<string, unknown>
  layers: Record<FreezeLayer, boolean>
  withFrame: boolean
  onToggleLayer: (l: FreezeLayer) => void
}) {
  return (
    <div
      role="region"
      aria-label="Model features for this shot"
      tabIndex={0}
      className="flex max-h-[713px] flex-col overflow-y-auto rounded-[10px] border border-line bg-white"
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
          layers={layers}
          withFrame={withFrame}
          onToggleLayer={onToggleLayer}
        />
      ))}
      <span className="px-3.5 pt-2 pb-3.5 text-[12px] leading-normal text-muted">
        Yellow dots are drawn on the freeze frame: click a row to switch its layer. "{MISSING}" means the value isn't in
        the data yet.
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
}: {
  id: GroupId
  used: boolean
  row: Record<string, unknown>
  layers: Record<FreezeLayer, boolean>
  withFrame: boolean
  onToggleLayer: (l: FreezeLayer) => void
  /** Where the group's heading sticks, below any heading above it. */
  stickyTop?: number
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
  // The row whose xG sits closest to what happened (1 for a goal, 0 otherwise).
  // Needs at least two values to compare.
  const scored = [
    { id: 'SB', value: shot.statsbomb_xg },
    ...(['M1', 'M2', 'M3', 'M4', 'M5'] as ModelId[]).map((id) => ({ id, value: modelXg(id, prediction).value })),
  ]
    .filter((r): r is { id: string; value: number } => r.value != null)
    .map((r) => ({ id: r.id, d: Math.abs((goal ? 1 : 0) - r.value) }))
  const bestId = scored.length >= 2 ? scored.reduce((a, b) => (b.d < a.d ? b : a)).id : null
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
          best={bestId === 'SB'}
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
                best={bestId === id}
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
  best,
  chevron,
  onClick,
  segments,
}: {
  label: string
  sub: string
  value: number | null
  goal: boolean
  selected?: boolean
  best?: boolean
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
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-semibold">{label}</span>
          {best && (
            <span className="rounded-full bg-grass px-2 py-px text-[12px] font-semibold text-chalk">Best prediction</span>
          )}
        </span>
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
}: {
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
  const best = bestModelFor(shot.goal === 1, prediction) === model.id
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
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-display text-[26px] leading-none font-bold">{model.id}</span>
                {best && (
                  <span className="rounded-full bg-grass px-2 py-px text-[12px] font-semibold text-chalk">Best prediction</span>
                )}
              </span>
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
