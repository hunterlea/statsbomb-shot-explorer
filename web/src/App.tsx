import { useEffect, useRef, useState } from 'react'
import { openDb } from './db/duck'
import {
  competitions,
  distinctValues,
  seasons,
  shotDetail,
  shotsWhere,
  totals,
  type PlotShot,
} from './queries'
import { Pitch } from './components/Pitch'
import { FilterButton, FilterSheet, LIST_FIELDS, type Editing } from './components/FilterSheet'
import { Footer } from './components/Footer'
import { AreaList } from './components/AreaList'
import { useIsPhone } from './useIsPhone'
import { ShotSheet } from './components/ShotSheet'
import {
  filtersFromUrl,
  filtersToSql,
  filtersToUrl,
  addValue,
  filterOnField,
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

/**
 * The filters, applied the moment they change and kept in the URL so a link
 * carries the exact question.
 */
function useUrlFilters() {
  const [filters, setFilters] = useState<Filter[]>(() => filtersFromUrl(window.location.search))

  useEffect(() => {
    const url = filtersToUrl(filters)
    window.history.replaceState(null, '', url ? `?${url}` : window.location.pathname)
  }, [filters])

  return { filters, setFilters }
}

function App() {
  const [status, setStatus] = useState<Status>('loading')
  const [message, setMessage] = useState('Starting DuckDB...')
  const { filters, setFilters } = useUrlFilters()
  const [options, setOptions] = useState<Partial<Record<FieldKey, string[]>>>({})
  const [shots, setShots] = useState<PlotShot[]>([])
  const [summary, setSummary] = useState<Totals>(NO_TOTALS)
  const [overall, setOverall] = useState<Totals>(NO_TOTALS)
  const [editing, setEditing] = useState<Editing>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const filterButtonRef = useRef<HTMLButtonElement>(null)
  const [picked, setPicked] = useState<{ shot: Shot; row: Record<string, unknown> } | null>(null)
  const [minimised, setMinimised] = useState(false)
  // The shots in the square last clicked, while their list is open.
  const [area, setArea] = useState<{ shots: PlotShot[]; at: { left: number; top: number } } | null>(null)
  // The shots the sheet can step through, and where it is among them.
  const [nearby, setNearby] = useState<{ shots: PlotShot[]; index: number } | null>(null)
  const phone = useIsPhone()
  const firstQuery = useRef(true)

  const where = filtersToSql(filters) ?? 'TRUE'

  useEffect(() => {
    let cancelled = false
    openDb()
      .then(async () => {
        const [comps, seas, body, type, outcome, pattern, excluded, all] = await Promise.all([
          competitions(),
          seasons(),
          distinctValues('body_part'),
          distinctValues('shot_type'),
          distinctValues('outcome'),
          distinctValues('play_pattern'),
          distinctValues('excluded_reason'),
          totals('TRUE'),
        ])
        if (cancelled) return
        setOptions({
          competition: comps.map((c) => c.label),
          season: seas,
          bodyPart: body,
          shotType: type,
          outcome,
          playPattern: pattern,
          excludedReason: excluded,
        })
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
    // A typed search or a run of edits lands as one query. The first one, as
    // the page opens, does not wait.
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

  const pick = (s: PlotShot) => {
    setArea(null)
    shotDetail(s.shot_id)
      .then((detail) => {
        if (!detail) return
        setPicked(detail)
        setMinimised(false)
        setEditing(null)
      })
      .catch((err: unknown) => console.error('shot query failed', err))
  }

  if (status === 'loading') {
    return (
      <div className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <div className="font-display text-[22px] font-bold">{message}</div>
          <div className="mt-2 text-[13px] text-chalk/70">First load downloads DuckDB, about 30 MB</div>
        </div>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="grid min-h-screen place-items-center p-8">
        <div className="max-w-2xl">
          <h1 className="mb-2 font-display text-[28px] font-bold">Could not start</h1>
          <pre className="overflow-auto rounded-lg bg-grass-deep p-4 font-mono text-xs leading-relaxed text-chalk">
            {message}
          </pre>
        </div>
      </div>
    )
  }

  const filtered = where !== 'TRUE'
  const truncated = summary.shots > shots.length
  const openSheet = (next: Editing = null) => {
    setEditing(next)
    setSheetOpen(true)
  }
  const closeSheet = () => {
    setSheetOpen(false)
    setEditing(null)
    filterButtonRef.current?.focus()
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b-[3px] border-yellow bg-chalk text-ink">
        <div className="mx-auto flex max-w-[1280px] items-center gap-2.5 px-[clamp(16px,3vw,40px)] py-2.5">
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
            <rect x="1" y="1" width="28" height="28" rx="7" fill="#1d6b3c" />
            <path d="M8 8h14v8a7 7 0 0 1-14 0z" fill="none" stroke="#f6f8f1" strokeWidth="2" />
            <circle cx="15" cy="16" r="2.6" fill="#ffd23f" />
          </svg>
          <span className="font-display text-[22px] font-bold tracking-[0.01em]">StatsBomb Shot Explorer</span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-[clamp(16px,3vw,40px)] pt-5 pb-8">
        {/* No heading on screen: the pitch speaks for itself. */}
        <h1 className="sr-only">Where shots are taken</h1>
        <div className="flex items-center justify-center gap-3 sm:gap-3.5">
          <FilterButton
            buttonRef={filterButtonRef}
            count={pillCount(filters)}
            expanded={sheetOpen}
            onClick={() => openSheet()}
          />
          <Totals summary={summary} overall={overall} filtered={filtered} />
        </div>


        <section aria-label="Shot map">
          <Pitch
            shots={shots}
            selectedId={picked?.shot.shot_id ?? null}
            selectedGoal={picked?.shot.goal === 1}
            onPick={(s, around) => {
              setNearby({ shots: around, index: Math.max(0, around.findIndex((a) => a.shot_id === s.shot_id)) })
              pick(s)
            }}
            onArea={(hits, at) => setArea({ shots: hits, at })}
            area={area?.at ?? null}
            note={
              truncated
                ? `Showing a mixed sample of ${shots.length.toLocaleString()} of ${summary.shots.toLocaleString()} shots. Add a filter to see them all.`
                : null
            }
          >
            {area && !phone && (
              <AreaList
                shots={area.shots}
                at={area.at}
                phone={false}
                onClose={() => setArea(null)}
                onPick={(i) => {
                  setNearby({ shots: area.shots, index: i })
                  pick(area.shots[i]!)
                }}
              />
            )}
          </Pitch>
          {area && phone && (
            <AreaList
              shots={area.shots}
              at={area.at}
              phone
              onClose={() => setArea(null)}
              onPick={(i) => {
                setNearby({ shots: area.shots, index: i })
                pick(area.shots[i]!)
              }}
            />
          )}
        </section>
      </main>

      <Footer />

      <FilterSheet
        open={sheetOpen}
        onClose={closeSheet}
        filters={filters}
        onChange={setFilters}
        options={options}
        shotCount={summary.shots}
        editing={editing}
        onEditing={setEditing}
      />

      {picked && (
        <ShotSheet
          shot={picked.shot}
          row={picked.row}
          minimised={minimised}
          onMinimise={() => setMinimised(true)}
          onRestore={() => {
            setMinimised(false)
            setSheetOpen(false)
            setEditing(null)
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
            // Switch the filter on or off without opening the filter panel. A
            // name or closed-list value is a pill; the minute is that exact
            // minute.
            setFilters((cur) => {
              const on = isOnShotValue(cur, field, value)
              if (LIST_FIELDS.includes(field)) return on ? removeValue(cur, field, value) : addValue(cur, field, value)
              return setFieldFilter(cur, field, on ? null : { operator: 'between', value, value2: value })
            })
          }}
        />
      )}
    </div>
  )
}

/** Whether the map is filtered on exactly this value of a shot. */
function isOnShotValue(filters: Filter[], field: FieldKey, value: string): boolean {
  if (LIST_FIELDS.includes(field)) return valuesOnField(filters, field).includes(value)
  const f = filterOnField(filters, field)
  return !!f && f.operator === 'between' && f.value === value && f.value2 === value
}

/** The scoreboard: shots, goals, conversion and mean xG for the filters. */
function Totals({ summary, overall, filtered }: { summary: Totals; overall: Totals; filtered: boolean }) {
  const ofLine = (n: number) => (filtered ? `of ${n.toLocaleString()}` : 'All shots')
  const convDiff = summary.conversion - overall.conversion
  const xgDiff = summary.meanXg != null && overall.meanXg != null ? summary.meanXg - overall.meanXg : null
  const signed = (v: number, digits: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}`

  return (
    <dl
      aria-label="Totals for the current filters"
      className="num m-0 grid min-w-0 flex-1 grid-cols-4 items-stretch overflow-hidden rounded-xl border-2 border-chalk/55 bg-grass-deep/35 sm:flex sm:flex-none"
    >
      <Stat label="Shots" value={summary.shots.toLocaleString()} sub={ofLine(overall.shots)} />
      <Stat label="Goals" value={summary.goals.toLocaleString()} sub={ofLine(overall.goals)} yellow />
      <div className="flex min-w-0 flex-col justify-center border-r-2 border-chalk/25 px-2 py-1.5 sm:gap-1 sm:px-[18px] sm:py-2">
        <dt className="text-[12px] whitespace-nowrap text-chalk/85 sm:text-[14px]">Converted</dt>
        <dd className="m-0 flex items-center gap-2">
          <span className="font-display text-[22px] leading-[1.05] font-bold sm:text-[30px]">{summary.conversion.toFixed(1)}%</span>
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
              {signed(convDiff, 1)} pts<span className="hidden sm:inline"> vs all shots</span>
            </>
          ) : (
            'All shots'
          )}
        </span>
      </div>
      <Stat
        label={
          <>
            Mean <span className="hidden sm:inline">StatsBomb </span>xG
          </>
        }
        value={summary.meanXg != null ? summary.meanXg.toFixed(3) : 'n/a'}
        sub={
          filtered && xgDiff != null ? (
            <>
              {signed(xgDiff, 3)}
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
      <dd className={`m-0 font-display text-[22px] leading-[1.05] font-bold sm:text-[30px] ${yellow ? 'text-ink' : ''}`}>{value}</dd>
      <span
        className={`truncate text-[12px] sm:text-[14px] ${yellow ? 'text-yellow-ink' : highlightSub ? 'font-semibold text-yellow' : 'text-chalk/85'}`}
      >
        {sub}
      </span>
    </div>
  )
}

export default App
