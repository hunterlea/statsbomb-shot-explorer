import { useEffect, useRef, useState } from 'react'
import { hasPredictions, onLoadStage, openDb } from './db/duck'
import { LoadError, Loading, Masthead, type Stage } from './components/Loading'
import { rangesFor, shotColumns, shotDetail, shotsWhere, totals, valuesFor, type PlotShot } from './queries'
import { formatXg, XG_DIGITS } from './units'
import { Pitch, PitchKey } from './components/Pitch'
import {
  AddFilterSheet,
  DockedFilters,
  FilterButton,
  FilterDrawer,
  type Options,
  type Ranges,
} from './components/FilterSheet'
import { Footer } from './components/Footer'
import { AreaList } from './components/AreaList'
import { useIsPhone } from './useIsPhone'
import { ShotSheet } from './components/ShotSheet'
import {
  filtersFromUrl,
  filtersToSql,
  usableFilters,
  filtersToUrl,
  addValue,
  clickRange,
  FEATURE_KEYS,
  FIELDS,
  featureColumn,
  fieldSpec,
  filterOnField,
  isListField,
  pillCount,
  removeValue,
  setFieldFilter,
  valuesOnField,
  type FieldKey,
  type Filter,
} from './filters'
import type { Shot } from './types'
import './index.css'

type Status = 'loading' | 'ready' | 'error'

/** Above this the map gets unreadable and sluggish. */
const PLOT_LIMIT = 20000

type Totals = Awaited<ReturnType<typeof totals>>
const NO_TOTALS: Totals = { shots: 0, goals: 0, conversion: 0, meanXg: null }

/** The filters, kept in the URL. */
function useUrlFilters() {
  const [filters, setFilters] = useState<Filter[]>(() => filtersFromUrl(window.location.search))

  useEffect(() => {
    // Only the filter params are rewritten; anything else in the URL stays.
    const params = new URLSearchParams(window.location.search)
    params.delete('f')
    params.delete('conj')
    for (const [k, v] of new URLSearchParams(filtersToUrl(filters))) params.append(k, v)
    const qs = params.toString()
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname)
  }, [filters])

  return { filters, setFilters }
}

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
  const [summary, setSummary] = useState<Totals>(NO_TOTALS)
  const [overall, setOverall] = useState<Totals>(NO_TOTALS)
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
      ? [`Showing a sample of ${shots.length.toLocaleString()} of ${summary.shots.toLocaleString()} shots. Add a filter to see every shot.`]
      : []),
    ...(ownHalf > 0 ? [`${ownHalf.toLocaleString()} ${ownHalf === 1 ? 'shot' : 'shots'} from the shooter's own half aren't shown.`] : []),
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
            <Pitch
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
            </Pitch>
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

/** Whether the map is filtered on exactly this value of a shot. */
function isOnShotValue(filters: Filter[], field: FieldKey, value: string): boolean {
  if (isListField(field)) return valuesOnField(filters, field).includes(value)
  const f = filterOnField(filters, field)
  if (!f) return false
  if (fieldSpec(field).kind === 'boolean') return f.operator === 'is' && f.value === value
  const [lo, hi] = clickRange(value)
  return f.operator === 'between' && f.value === lo && f.value2 === hi
}

/** The scoreboard: shots, goals, conversion and average xG for the filters. */
function Totals({ summary, overall, filtered }: { summary: Totals; overall: Totals; filtered: boolean }) {
  const ofLine = (n: number) => (filtered ? `of ${n.toLocaleString()}` : 'All shots')
  const convDiff = summary.conversion - overall.conversion
  const xgDiff = summary.meanXg != null && overall.meanXg != null ? summary.meanXg - overall.meanXg : null
  const signed = (v: number, digits: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}`

  return (
    <dl
      aria-label="Totals for the current filters"
      className="num m-0 grid min-w-0 flex-1 grid-cols-4 items-stretch rounded-xl border-2 border-chalk/55 bg-grass-deep/35 sm:flex sm:flex-none"
    >
      <Stat label="Shots" value={summary.shots.toLocaleString()} sub={ofLine(overall.shots)} />
      <Stat label="Goals" value={summary.goals.toLocaleString()} sub={ofLine(overall.goals)} yellow />
      <div className="flex min-w-0 flex-col justify-center border-r-2 border-chalk/25 px-2 py-1.5 sm:gap-1 sm:px-[18px] sm:py-2">
        <dt className="text-[12px] whitespace-nowrap text-chalk/85 sm:text-[14px]">Conversion</dt>
        <dd className="m-0 flex items-center gap-2">
          <span className="font-display text-[20px] leading-[1.05] font-bold sm:text-[30px]">{summary.conversion.toFixed(1)}%</span>
          <span aria-hidden="true" className="relative hidden h-2 w-14 overflow-hidden rounded-full bg-chalk/25 sm:block">
            <span className="absolute inset-y-0 left-0 bg-yellow" style={{ width: `${Math.min(100, summary.conversion)}%` }} />
            {filtered && (
              <span
                className="absolute -inset-y-0.5 w-0.5 bg-chalk"
                style={{ left: `${Math.min(100, overall.conversion)}%` }}
              />
            )}
          </span>
        </dd>
        <span className={`text-[12px] whitespace-nowrap sm:text-[14px] ${filtered ? 'font-semibold text-yellow' : 'text-chalk/85'}`}>
          {filtered ? (
            <>
              {signed(convDiff, 1)} <abbr title="percentage points" className="no-underline">pp</abbr><span className="hidden sm:inline"> vs all shots</span>
            </>
          ) : (
            'All shots'
          )}
        </span>
      </div>
      <Stat
        label={
          <span className="inline-flex items-center gap-1.5">
            <span>
              <span className="sm:hidden">Avg</span><span className="hidden sm:inline">Average StatsBomb</span> xG
            </span>
            <XgHelp />
          </span>
        }
        value={formatXg(summary.meanXg)}
        sub={
          filtered && xgDiff != null ? (
            <>
              {signed(xgDiff, XG_DIGITS)}
              <span className="hidden sm:inline"> vs all shots</span>
            </>
          ) : (
            'All shots'
          )
        }
        highlightSub={filtered && xgDiff != null}
        last
      />
    </dl>
  )
}

function Stat({
  label,
  value,
  sub,
  yellow,
  highlightSub,
  last,
}: {
  label: React.ReactNode
  value: string
  sub: React.ReactNode
  yellow?: boolean
  highlightSub?: boolean
  last?: boolean
}) {
  return (
    <div
      className={`flex min-w-0 flex-col justify-center px-2 py-1.5 sm:px-[18px] sm:py-2 ${last ? '' : 'border-r-2 border-chalk/25'} ${
        yellow ? 'bg-yellow' : ''
      }`}
    >
      <dt className={`text-[12px] whitespace-nowrap sm:text-[14px] ${yellow ? 'text-yellow-ink' : 'text-chalk/85'}`}>{label}</dt>
      <dd className={`m-0 font-display text-[20px] leading-[1.05] font-bold sm:text-[30px] ${yellow ? 'text-ink' : ''}`}>{value}</dd>
      <span
        className={`truncate text-[12px] sm:text-[14px] ${yellow ? 'text-yellow-ink' : highlightSub ? 'font-semibold text-yellow' : 'text-chalk/85'}`}
      >
        {sub}
      </span>
    </div>
  )
}

export default App

/** A "?" beside Average xG that says what xG is, on hover, focus or tap. */
function XgHelp() {
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-label="What is xG?"
        aria-describedby="xg-help"
        className="grid size-[18px] place-items-center rounded-full border-[1.5px] border-chalk/70 font-display text-[12px] leading-none font-bold text-chalk hover:bg-chalk/15 focus-visible:outline-3 focus-visible:outline-yellow"
      >
        ?
      </button>
      <span
        id="xg-help"
        role="tooltip"
        className="pointer-events-none invisible absolute top-[calc(100%+8px)] right-0 z-30 w-[min(260px,80vw)] rounded-lg bg-card px-3 py-2.5 text-left font-sans text-[13px] leading-snug font-normal whitespace-normal text-ink opacity-0 shadow-popover transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
      >
        xG (expected goals) is the chance a shot becomes a goal, from 0 to 1. Average xG is StatsBomb's xG averaged
        over the shots shown.
      </span>
    </span>
  )
}
