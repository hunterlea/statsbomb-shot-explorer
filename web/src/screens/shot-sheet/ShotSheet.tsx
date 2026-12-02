import { useEffect, useRef, useState } from 'react'
import { MODELS, type FreezeLayer, type ModelId, usesFreezeFrame } from '@/models/xgModels'
import type { FieldKey } from '@/models/filters'
import type { Shot } from '@/data/schemas'
import { ChevronLeftIcon, CrossIcon } from '@/components/icons/icons'
import { useIsPhone } from '@/hooks/useIsPhone'
import { usePlayersInShot } from './usePlayersInShot'
import { useShotPrediction } from './useShotPrediction'
import { BallPart } from '@/screens/shot-sheet/pitch-view/BallPart'
import { FeaturePanel } from '@/screens/shot-sheet/models/FeaturePanel'
import { IconButton } from '@/components/ui/IconButton'
import { ModelList } from '@/screens/shot-sheet/models/ModelList'
import { NearbyStepper } from './NearbyStepper'
import { PitchPart } from '@/screens/shot-sheet/pitch-view/PitchPart'
import { PushedModel } from '@/screens/shot-sheet/models/PushedModel'
import { type Chip, ShotDetails } from './ShotDetails'
import { TopBar } from '@/components/ui/TopBar'
import { DEFAULT_LAYERS } from '@/screens/shot-sheet/pitch-view/layers'
import type { Nearby } from './types'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { formatXg, prettyName } from '@/utils/format'
import { isOutsideModelSet } from '@/utils/shot'

/**
 * Everything about one shot: a Pitch page (freeze frame, then goal mouth and
 * details under it) and, for modelled shots, a Features page. On a desktop both
 * pages keep the xG by model list on the right. Minimising leaves a tab to restore it.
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

export function ShotSheet({ shot, row, minimised, onMinimise, onRestore, onFilter, isFiltered, nearby }: Props) {
  const [chosen, setChosen] = useState<ModelId>('M1')
  const [page, setPage] = useState<'shot' | 'models'>('shot')
  const [layers, setLayers] = useState(DEFAULT_LAYERS)
  // Whether the Pitch page shows the freeze frame's players and drawings.
  const [withFrame, setWithFrame] = useState(true)
  // On the Pitch page, picking a model shows the pitch as that model sees it:
  // the freeze frame on for M2, M4 and M5, off for M1 and M3.
  const pickOnPitch = (id: ModelId) => {
    setChosen(id)
    setWithFrame(usesFreezeFrame(MODELS[id]))
  }
  const toggleLayer = (l: FreezeLayer) => setLayers((cur) => ({ ...cur, [l]: !cur[l] }))
  const { players, loading } = usePlayersInShot(shot.shot_id)
  const prediction = useShotPrediction(shot.shot_id)
  // On a phone the sheet fills the screen, and a model's features open as a
  // page of their own on top of it.
  const phone = useIsPhone()
  const [pushed, setPushed] = useState<ModelId | null>(null)
  const [pushedView, setPushedView] = useState<'features' | 'data'>('features')
  const asideRef = useRef<HTMLElement>(null)
  const outside = isOutsideModelSet(row)

  // A new shot opens on its Pitch page with M1 picked.
  useEffect(() => {
    asideRef.current?.scrollTo({ top: 0 })
    setPage('shot')
    setPushed(null)
    setChosen('M1')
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
          aria-label="Minimise shot analysis"
          tabIndex={-1}
          className="slide absolute inset-0 border-0 bg-grass-deep/50 p-0"
          style={{ opacity: minimised ? 0 : 1 }}
        />
        <aside
          ref={asideRef}
          role="dialog"
          aria-modal="true"
          aria-label="Shot analysis"
          className={`slide relative flex h-full flex-col bg-chalk text-ink ${
            phone
              ? 'w-full overflow-hidden'
              : 'sheet w-[min(1280px,100%)] overflow-hidden shadow-sheet-right'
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
              title="Shot analysis"
              button={
                <IconButton label="Close shot analysis" onClick={onMinimise}>
                  <CrossIcon size={20} />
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
                    <span className="num font-display text-[20px] leading-none font-bold">
                      {formatXg(shot.statsbomb_xg)}
                    </span>
                  </span>
                </div>
                <span className="text-[14px] text-ink-soft">
                  {shot.player_name}, {shot.team}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1 max-md:hidden">
                {/* One button: it minimises to the "Shot analysis" tab, as
                    clicking anywhere outside the sheet does. */}
                <IconButton label="Minimise shot analysis" onClick={onMinimise}>
                  <CrossIcon size={20} />
                </IconButton>
              </div>
            </div>
            {nearby && <NearbyStepper nearby={nearby} phone={phone} />}
          </div>

          {/* The page switch sits in the body, so the head is the same height
              on both pages. Shots outside the modelling set have no Features page. */}
          {!outside && (
            <div className="flex flex-none px-4 pt-4 md:px-6">
              <SegmentedControl
                kind="tabs"
                label="Pages"
                options={[
                  ['shot', 'Pitch'],
                  ['models', 'Features'],
                ]}
                value={page}
                onChange={(p) => {
                  setPage(p)
                  setPushed(null)
                  asideRef.current?.scrollTo({ top: 0 })
                }}
                segmentClass="px-5"
              />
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
            <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(300px,380px)] gap-5 px-6 py-4">
              {/* The pitch fills the visible height; the goal mouth and the
                  shot's details follow under it as the column scrolls. */}
              <div className="thin-scroll flex min-h-0 flex-col gap-4 overflow-y-auto pr-1 [&>*]:flex-none">
                <PitchPart shot={shot} players={players} loading={loading} layers={layers} onToggleLayer={toggleLayer} withFrame={withFrame} onWithFrame={setWithFrame} fit />
                <BallPart shot={shot} />
                <ShotDetails shot={shot} row={row} chips={chips} onFilter={onFilter} isFiltered={isFiltered} />
              </div>
              <div className="thin-scroll min-h-0 overflow-y-auto pr-1">
                <ModelList
                  shot={shot}
                  prediction={prediction}
                  excludedReason={typeof row.excluded_reason === 'string' ? row.excluded_reason : null}
                  selected={modelId}
                  onSelect={pickOnPitch}
                />
              </div>
            </div>
          )}
          </div>
        </aside>
      </div>

      {/* On a phone the minimised shot lives in the header instead. */}
      {minimised && !phone && (
        <button
          type="button"
          onClick={onRestore}
          aria-label={`Shot analysis: reopen for ${shot.player_name}'s shot`}
          className={`tab fixed top-1/2 right-0 z-[55] flex min-h-[230px] w-14 -translate-y-1/2 flex-col items-center justify-center gap-3.5 rounded-l-xl border-0 py-4 text-ink shadow-sheet-right ${
            goal ? '' : 'miss'
          }`}
          style={{ background: goal ? 'var(--color-yellow)' : 'var(--color-chalk)' }}
        >
          <ChevronLeftIcon size={20} />
          <span className="rotate-180 font-display text-[24px] font-bold whitespace-nowrap [writing-mode:vertical-rl]">
            Shot analysis
          </span>
        </button>
      )}
    </>
  )
}
