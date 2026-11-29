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
import { SearchBar, type Editing } from './components/SearchBar'
import { ShotSheet } from './components/ShotSheet'
import {
  filtersFromUrl,
  filtersToSql,
  filtersToUrl,
  searchToSql,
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
 * The filters and the search phrase, applied the moment they change and kept
 * in the URL so a link carries the exact question.
 */
function useUrlState() {
  const [filters, setFilters] = useState<Filter[]>(() => filtersFromUrl(window.location.search))
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('q') ?? '')

  useEffect(() => {
    const parts = [filtersToUrl(filters)]
    if (search.trim()) parts.push(`q=${encodeURIComponent(search.trim())}`)
    const url = parts.filter(Boolean).join('&')
    window.history.replaceState(null, '', url ? `?${url}` : window.location.pathname)
  }, [filters, search])

  return { filters, setFilters, search, setSearch }
}

function App() {
  const [status, setStatus] = useState<Status>('loading')
  const [message, setMessage] = useState('Starting DuckDB...')
  const { filters, setFilters, search, setSearch } = useUrlState()
  const [options, setOptions] = useState<Partial<Record<FieldKey, string[]>>>({})
  const [shots, setShots] = useState<PlotShot[]>([])
  const [summary, setSummary] = useState<Totals>(NO_TOTALS)
  const [overall, setOverall] = useState<Totals>(NO_TOTALS)
  const [editing, setEditing] = useState<Editing>(null)
  const [picked, setPicked] = useState<{ shot: Shot; row: Record<string, unknown> } | null>(null)
  const [minimised, setMinimised] = useState(false)
  const firstQuery = useRef(true)

  const where = [filtersToSql(filters), searchToSql(search)].filter(Boolean).join(' AND ') || 'TRUE'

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

  return (
    <div className="min-h-dvh">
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

      <main className="mx-auto flex max-w-[1280px] flex-col gap-4 px-[clamp(16px,3vw,40px)] pt-6 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h1 id="map-title" className="m-0 font-display text-[clamp(30px,4vw,44px)] leading-[1.05] font-bold">
            Where shots are taken
          </h1>
          <Totals summary={summary} overall={overall} filtered={filtered} />
        </div>

        <section aria-labelledby="map-title" className="flex flex-col gap-4">
          <SearchBar
            filters={filters}
            search={search}
            options={options}
            editing={editing}
            onEditing={setEditing}
            onSearch={setSearch}
            onChange={setFilters}
          />
          {truncated && (
            <p className="m-0 text-[13px] text-chalk/75">
              Showing a mixed sample of {shots.length.toLocaleString()} of {summary.shots.toLocaleString()} shots. Add a
              filter to see them all.
            </p>
          )}
          <Pitch
            shots={shots}
            selectedId={picked?.shot.shot_id ?? null}
            selectedGoal={picked?.shot.goal === 1}
            onPick={pick}
          />
        </section>

        <footer className="mt-8 border-t-2 border-chalk/25 pt-3.5 text-[13px] leading-normal text-chalk/80">
          Data from StatsBomb's open data, queried in the browser with DuckDB. StatsBomb xG is StatsBomb's own. Model
          xG for M1 to M5 shows once the predictions file is loaded.
        </footer>
      </main>

      {picked && (
        <ShotSheet
          shot={picked.shot}
          row={picked.row}
          minimised={minimised}
          onMinimise={() => setMinimised(true)}
          onRestore={() => {
            setMinimised(false)
            setEditing(null)
          }}
          onFilter={(field, value) => {
            setMinimised(true)
            setEditing({ kind: 'edit', field, preset: value, fromShot: true })
          }}
        />
      )}
    </div>
  )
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
      className="num m-0 flex flex-wrap items-stretch overflow-hidden rounded-xl border-2 border-chalk/55 bg-grass-deep/35"
    >
      <Stat label="Shots" value={summary.shots.toLocaleString()} sub={ofLine(overall.shots)} />
      <Stat label="Goals" value={summary.goals.toLocaleString()} sub={ofLine(overall.goals)} yellow />
      <div className="flex flex-col justify-center gap-1 border-r-2 border-chalk/25 px-[18px] py-2">
        <dt className="text-[12px] text-chalk/75">Converted</dt>
        <dd className="m-0 flex items-center gap-2">
          <span className="font-display text-[30px] leading-[1.05] font-bold">{summary.conversion.toFixed(1)}%</span>
          <span aria-hidden="true" className="relative h-2 w-14 overflow-hidden rounded-full bg-chalk/25">
            <span className="absolute inset-y-0 left-0 bg-yellow" style={{ width: `${Math.min(100, summary.conversion)}%` }} />
            {filtered && (
              <span
                className="absolute -inset-y-0.5 w-0.5 bg-chalk"
                style={{ left: `${Math.min(100, overall.conversion)}%` }}
              />
            )}
          </span>
        </dd>
        <span className={`text-[12px] ${filtered ? 'font-semibold text-yellow' : 'text-chalk/75'}`}>
          {filtered ? `${signed(convDiff, 1)} pts vs all shots` : 'All shots'}
        </span>
      </div>
      <Stat
        label="Mean StatsBomb xG"
        value={summary.meanXg != null ? summary.meanXg.toFixed(3) : 'n/a'}
        sub={filtered && xgDiff != null ? `${signed(xgDiff, 3)} vs all shots` : 'All shots'}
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
  label: string
  value: string
  sub: string
  yellow?: boolean
  highlightSub?: boolean
  last?: boolean
}) {
  return (
    <div
      className={`flex flex-col justify-center px-[18px] py-2 ${last ? '' : 'border-r-2 border-chalk/25'} ${
        yellow ? 'bg-yellow' : ''
      }`}
    >
      <dt className={`text-[12px] ${yellow ? 'text-yellow-ink' : 'text-chalk/75'}`}>{label}</dt>
      <dd className={`m-0 font-display text-[30px] leading-[1.05] font-bold ${yellow ? 'text-ink' : ''}`}>{value}</dd>
      <span
        className={`text-[12px] ${yellow ? 'text-yellow-ink' : highlightSub ? 'font-semibold text-yellow' : 'text-chalk/75'}`}
      >
        {sub}
      </span>
    </div>
  )
}

export default App
