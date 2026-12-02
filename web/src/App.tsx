import { useEffect, useRef, useState } from 'react'
import { hasPredictions, onLoadStage, openDb } from '@/db/duck'
import { LoadError, Loading, type Stage } from '@/components/layout/Loading'
import { Masthead } from '@/components/layout/Masthead'
import { rangesFor, shotColumns, shotDetail, shotsWhere, totals, valuesFor, type PlotShot } from './queries'
import { ShotMap } from '@/features/shot-map/ShotMap'
import { PitchKey } from '@/features/shot-map/PitchKey'
import { AddFilterSheet } from '@/features/filters/AddFilterSheet'
import { FilterButton } from '@/features/filters/FilterButton'
import { FilterDrawer } from '@/features/filters/FilterDrawer'
import { DockedFilters } from '@/features/filters/FilterPanel'
import type { Options, Ranges } from '@/features/filters/constants'
import { Footer } from '@/components/layout/Footer'
import { AreaList } from '@/features/shot-map/AreaList'
import { useIsPhone } from '@/hooks/useIsPhone'
import { ShotSheet } from '@/features/shot-sheet/ShotSheet'
import {
  filtersToSql,
  usableFilters,
  addValue,
  clickRange,
  FEATURE_KEYS,
  FIELDS,
  featureColumn,
  fieldSpec,
  isListField,
  isOnShotValue,
  pillCount,
  removeValue,
  setFieldFilter,
  type FieldKey,
} from './filters'
import type { Shot } from './types'
import './index.css'
import { type TotalCounts, Totals } from '@/features/shot-map/Totals'
import { useUrlFilters } from '@/features/filters/useUrlFilters'
import { formatCount } from '@/utils/format'

type Status = 'loading' | 'ready' | 'error'

/** Above this the map gets unreadable and sluggish. */
const PLOT_LIMIT = 20000

const NO_TOTALS: TotalCounts = { shots: 0, goals: 0, conversion: 0, meanXg: null }

function App() {
  const [status, setStatus] = useState<Status>('loading')
  const [message, setMessage] = useState('')
  const [stage, setStage] = useState<Stage>('engine')
  const { filters, setFilters } = useUrlFilters()
  const [options, setOptions] = useState<Options>({})
  const [ranges, setRanges] = useState<Ranges>({})
  const [columns, setColumns] = useState<Set<string> | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [shots, setShots] = useState<PlotShot[]>([])
  const [summary, setSummary] = useState<TotalCounts>(NO_TOTALS)
  const [overall, setOverall] = useState<TotalCounts>(NO_TOTALS)
  const [sheetOpen, setSheetOpen] = useState(false)
  const filterButtonRef = useRef<HTMLButtonElement>(null)
  const [picked, setPicked] = useState<{ shot: Shot; row: Record<string, unknown> } | null>(null)
  const [minimised, setMinimised] = useState(false)
  const [area, setArea] = useState<{ shots: PlotShot[]; at: { left: number; top: number } } | null>(null)
  const [nearby, setNearby] = useState<{ shots: PlotShot[]; index: number } | null>(null)
  const phone = useIsPhone()
  const firstQuery = useRef(true)
  // Only the latest pick may fill the sheet.
  const pickToken = useRef(0)

  const usable = usableFilters(filters, { predictions: hasPredictions })
  const where = filtersToSql(usable) ?? 'TRUE'

  useEffect(() => {
    let cancelled = false
    onLoadStage((s) => {
      if (!cancelled) setStage(s)
    })
    openDb()
      .then(async () => {
        if (!cancelled) setStage('filters')
        const cols = await shotColumns()
        // Every field there is a column for: the list fields get their values,
        // the number fields their lowest and highest.
        const keys = ([...Object.keys(FIELDS), ...FEATURE_KEYS] as FieldKey[]).filter((k) => {
          const c = featureColumn(k)
          return k !== 'dataSplit' && (!c || cols.has(c))
        })
        const lists: Record<string, string> = {}
        const numbers: Record<string, string> = {}
        for (const k of keys) {
          const spec = fieldSpec(k)
          if (isListField(k)) lists[k] = spec.column
          else if (spec.kind === 'number') numbers[k] = spec.column
        }
        const [values, rng, all] = await Promise.all([valuesFor(lists), rangesFor(numbers), totals('TRUE')])
        if (cancelled) return
        // Newest season first.
        if (values.season) values.season.reverse()
        setColumns(cols)
        setOptions(values as Options)
        setRanges(rng as Ranges)
        setOverall(all)
        setStatus('ready')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setStatus('error')
        setMessage(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (status !== 'ready') return
    let cancelled = false
    const delay = firstQuery.current ? 0 : 250
    firstQuery.current = false
    const timer = window.setTimeout(() => {
      Promise.all([totals(where), shotsWhere(where, PLOT_LIMIT)])
        .then(([t, rows]) => {
          if (cancelled) return
          setSummary(t)
          setShots(rows)
        })
        .catch((err: unknown) => {
          if (cancelled) return
          setStatus('error')
          setMessage(err instanceof Error ? err.message : String(err))
        })
    }, delay)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [where, status])

  // The square's list and the nearby stepper hold shots from the old map.
  useEffect(() => {
    setArea(null)
    setNearby(null)
  }, [where])

  const pick = (s: PlotShot) => {
    setArea(null)
    const token = ++pickToken.current
    shotDetail(s.shot_id)
      .then((detail) => {
        if (token !== pickToken.current) return
        setPicked(detail)
        if (detail) setMinimised(false)
      })
      .catch((err: unknown) => {
        console.error('shot query failed', err)
        if (token === pickToken.current) setPicked(null)
      })
  }

  const pickInArea = (shots: PlotShot[], id: string) => {
    const index = shots.findIndex((s) => s.shot_id === id)
    if (index < 0) return
    setNearby({ shots, index })
    pick(shots[index]!)
  }

  if (status === 'loading') return <Loading stage={stage} />
  if (status === 'error') return <LoadError message={message} />

  const filtered = where !== 'TRUE'
  const truncated = summary.shots > shots.length
  const ownHalf = shots.filter((s) => s.x < 60).length
  const notes = [
    ...(truncated
      ? [`Showing a sample of ${formatCount(shots.length)} of ${formatCount(summary.shots)} shots. Add a filter to see every shot.`]
      : []),
    ...(ownHalf > 0 ? [`${formatCount(ownHalf)} ${ownHalf === 1 ? 'shot' : 'shots'} from the shooter's own half aren't shown.`] : []),
  ]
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
<Masthead />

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
              onPick={(s, around) => {
                setNearby({ shots: around, index: Math.max(0, around.findIndex((a) => a.shot_id === s.shot_id)) })
                pick(s)
              }}
              onArea={(hits, at) => setArea({ shots: hits, at })}
              area={area?.at ?? null}
              below={<PitchKey notes={notes} className="-mt-1 justify-end min-[1400px]:hidden" />}
            >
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
          onRestore={() => {
            setMinimised(false)
            setSheetOpen(false)
            setAddOpen(false)
          }}
          nearby={
            nearby && nearby.shots.length > 1
              ? {
                  index: nearby.index,
                  goals: nearby.shots.map((s) => s.goal === 1),
                  onStep: (delta) => {
                    const n = nearby.shots.length
                    const index = (nearby.index + delta + n) % n
                    setNearby({ ...nearby, index })
                    pick(nearby.shots[index]!)
                  },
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
