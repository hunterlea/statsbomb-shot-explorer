import { useRef, useState } from 'react'
import { hasPredictions } from '@/data/duck'
import { Loading } from './Loading'
import { LoadError } from '@/screens/error/ErrorScreen'
import { Masthead } from './Masthead'
import { ShotChip } from './ShotChip'
import { ShotMap } from '@/screens/shot-map/ShotMap'
import { PitchKey } from '@/screens/shot-map/PitchKey'
import { AddFilterSheet } from '@/screens/filters/AddFilterSheet'
import { FilterButton } from '@/screens/filters/FilterButton'
import { FilterDrawer } from '@/screens/filters/FilterDrawer'
import { DockedFilters } from '@/screens/filters/FilterPanel'
import { Footer } from './Footer'
import { AreaList } from '@/screens/shot-map/AreaList'
import { useIsPhone } from '@/hooks/useIsPhone'
import { ShotSheet } from '@/screens/shot-sheet/ShotSheet'
import {
  filtersToSql,
  usableFilters,
  addValue,
  clickRange,
  fieldSpec,
  isListField,
  isOnShotValue,
  pillCount,
  removeValue,
  setFieldFilter,
} from '@/models/filters'
import '@/index.css'
import { Totals } from '@/screens/shot-map/Totals'
import { useUrlFilters } from '@/screens/filters/useUrlFilters'
import { formatCount } from '@/utils/format'
import { useShotData } from '@/hooks/useShotData'
import { useShotPick } from '@/hooks/useShotPick'

/** The most shots the "Explore all" button steps through. */
const EXPLORE_MAX = 500

function App() {
  const { filters, setFilters } = useUrlFilters()
  const [addOpen, setAddOpen] = useState(false)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const filterButtonRef = useRef<HTMLButtonElement>(null)
  const phone = useIsPhone()

  const usable = usableFilters(filters, { predictions: hasPredictions })
  const where = filtersToSql(usable) ?? 'TRUE'

  const { status, message, stage, options, ranges, columns, shots, summary, overall } = useShotData(where, usable)
  const { picked, minimised, setMinimised, area, setArea, nearby, pickOnMap, pickInArea, exploreAll, stepNearby, clear } = useShotPick(where)

  if (status === 'loading') return <Loading stage={stage} />
  if (status === 'error') return <LoadError message={message} />

  const filtered = where !== 'TRUE'
  const truncated = summary.shots > shots.length
  // Few enough shots to step through them all from one button on the pitch.
  const explorable = shots.length > 1 && !truncated && shots.length <= EXPLORE_MAX
  const ownHalf = shots.filter((s) => s.x < 60).length
  const notes = [
    ...(truncated
      ? [`Showing a sample of ${formatCount(shots.length)} of ${formatCount(summary.shots)} shots. Add a filter to see every shot.`]
      : []),
    ...(ownHalf > 0 ? [`${formatCount(ownHalf)} ${ownHalf === 1 ? 'shot' : 'shots'} from the shooter's own half aren't shown.`] : []),
  ]
  const restoreSheet = () => {
    setMinimised(false)
    setSheetOpen(false)
    setAddOpen(false)
  }
  const closeSheet = () => {
    setSheetOpen(false)
    filterButtonRef.current?.focus()
  }
  const panel = {
    filters,
    onChange: setFilters,
    options,
    ranges,
    onAddFilter: () => setAddOpen(true),
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Masthead
        shot={
          phone && picked && minimised ? (
            <ShotChip goal={picked.shot.goal === 1} onOpen={restoreSheet} onClose={clear} />
          ) : undefined
        }
      />

      {/* Desktop: the filters beside the pitch, as tall as the totals and the
          pitch together. Below that, a button opens them as a sheet. */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 px-[clamp(16px,3vw,40px)] pt-5 pb-8 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        <h1 className="sr-only">xG Shot Explorer</h1>
        <div className="relative max-lg:hidden">
          <DockedFilters {...panel} className="absolute inset-0" />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {/* The key sits to the right of the totals where there is room,
              and under the pitch where there is not. */}
          <div className="relative flex items-center justify-center gap-3 sm:gap-3.5">
            <FilterButton
              buttonRef={filterButtonRef}
              count={pillCount(usable)}
              expanded={sheetOpen}
              onClick={() => setSheetOpen(true)}
              className="lg:hidden"
            />
            <Totals summary={summary} overall={overall} filtered={filtered} />
            <PitchKey notes={notes} className="absolute right-0 bottom-0 max-[1399px]:hidden" />
          </div>

          <section aria-label="Shot map">
            <ShotMap
              shots={shots}
              selectedId={picked?.shot.shot_id ?? null}
              selectedGoal={picked?.shot.goal === 1}
              hoverId={area ? hoverId : null}
              onPick={pickOnMap}
              onArea={(hits, at) => setArea({ shots: hits, at })}
              area={area?.at ?? null}
              below={<PitchKey notes={notes} className="-mt-1 justify-end min-[1400px]:hidden" />}
            >
              {/* A small selection can be stepped through whole, from the
                  first shot, with the sheet's stepper. */}
              {!area && explorable && (
                <button
                  type="button"
                  onClick={() => exploreAll(shots)}
                  className="btn-primary absolute bottom-3 left-1/2 z-[2] -translate-x-1/2 whitespace-nowrap shadow-popover sm:bottom-5"
                >
                  Explore all {formatCount(shots.length)} shots
                </button>
              )}
              {area && !phone && (
                <AreaList
                  shots={area.shots}
                  at={area.at}
                  phone={false}
                  onClose={() => setArea(null)}
                  onHover={setHoverId}
                  onPick={(id) => pickInArea(area.shots, id)}
                />
              )}
            </ShotMap>
            {area && phone && (
              <AreaList
                shots={area.shots}
                at={area.at}
                phone
                onClose={() => setArea(null)}
                onHover={setHoverId}
                onPick={(id) => pickInArea(area.shots, id)}
              />
            )}
          </section>
        </div>
      </main>

      <Footer />

      <FilterDrawer {...panel} open={sheetOpen} onClose={closeSheet} shotCount={summary.shots} />
      <AddFilterSheet open={addOpen} onClose={() => setAddOpen(false)} filters={filters} onChange={setFilters} columns={columns} />

      {picked && (
        <ShotSheet
          shot={picked.shot}
          row={picked.row}
          minimised={minimised}
          onMinimise={() => setMinimised(true)}
          onRestore={restoreSheet}
          nearby={
            nearby && nearby.shots.length > 1
              ? {
                  index: nearby.index,
                  goals: nearby.shots.map((s) => s.goal === 1),
                  onStep: stepNearby,
                  all: nearby.all,
                }
              : null
          }
          isFiltered={(field, value) => isOnShotValue(filters, field, value)}
          onFilter={(field, value) => {
            // A number filters to a narrow band around this shot's value.
            setFilters((cur) => {
              const on = isOnShotValue(cur, field, value)
              const kind = fieldSpec(field).kind
              if (isListField(field)) return on ? removeValue(cur, field, value) : addValue(cur, field, value)
              if (kind === 'boolean') return setFieldFilter(cur, field, on ? null : { operator: 'is', value })
              const [lo, hi] = clickRange(value)
              return setFieldFilter(cur, field, on ? null : { operator: 'between', value: lo, value2: hi })
            })
          }}
        />
      )}
    </div>
  )
}

export default App
