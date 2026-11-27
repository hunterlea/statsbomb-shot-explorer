import { useEffect, useRef, useState } from 'react'
import { openDb } from './db/duck'
import {
  competitions,
  distinctValues,
  shotsWhere,
  totals,
} from './queries'
import { Pitch } from './components/Pitch'
import { FilterBar } from './components/FilterBar'
import { ShotPanel } from './components/ShotPanel'
import {
  addFilter,
  filterFor,
  filtersFromUrl,
  filtersToSql,
  filtersToUrl,
  type FieldKey,
  type Filter,
} from './filters'
import type { GroupCount, Shot } from './types'
import './index.css'

type Status = 'loading' | 'ready' | 'error'

/** Above this the pitch gets unreadable and sluggish. */
const PLOT_LIMIT = 20000

/**
 * The filters, applied the moment they change.
 *
 * There is no draft and no Apply: a clicked value, an edited badge and a
 * typed number all run straight away. The query effect below debounces by
 * a quarter second, so a burst of keystrokes settles into one query rather
 * than firing per character.
 *
 * The list lives in the URL so a link carries the exact question.
 */
function useFilters() {
  const [filters, setFilters] = useState<Filter[]>(() =>
    filtersFromUrl(window.location.search),
  )

  useEffect(() => {
    const url = filtersToUrl(filters)
    window.history.replaceState(null, '', url ? `?${url}` : window.location.pathname)
  }, [filters])

  return { filters, setFilters }
}

/** The SQL the pitch and totals are both using, shown in the SQL panel. */
function useWhere(filters: Filter[], status: Status): string | null {
  if (status !== 'ready') return null
  return filtersToSql(filters)
}

function App() {
  const [status, setStatus] = useState<Status>('loading')
  const [message, setMessage] = useState('Starting DuckDB...')
  const { filters, setFilters } = useFilters()
  /** The first query runs at once; later ones wait out the edit debounce. */
  const firstQuery = useRef(true)
  const [allCompetitions, setAllCompetitions] = useState<GroupCount[]>([])
  const [options, setOptions] = useState<Record<string, string[]>>({})
  const [shots, setShots] = useState<Shot[]>([])
  const [selected, setSelected] = useState<Shot | null>(null)
  /** Whether the inspect panel is expanded or minimised to its handle. */
  const [panelOpen, setPanelOpen] = useState(false)
  const [summary, setSummary] = useState({
    shots: 0,
    goals: 0,
    conversion: 0,
    meanXg: null as number | null,
  })

  const where = useWhere(filters, status)

  useEffect(() => {
    let cancelled = false

    openDb()
      .then(async () => {
        if (cancelled) return
        const [every, body, type, outcome, pattern] = await Promise.all([
          competitions(),
          distinctValues('body_part'),
          distinctValues('shot_type'),
          distinctValues('outcome'),
          distinctValues('play_pattern'),
        ])
        if (cancelled) return
        setAllCompetitions(every)
        setOptions({
          body_part: body,
          shot_type: type,
          outcome,
          play_pattern: pattern,
        })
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
    const clause = where ?? 's.x IS NOT NULL AND s.y IS NOT NULL'
    // Filters apply as they are edited, so the query waits out a short
    // pause: a typed value or a run of clicks lands as one query. The very
    // first one does not wait — the page has just finished loading.
    const delay = firstQuery.current ? 0 : 250
    firstQuery.current = false

    const timer = window.setTimeout(() => {
      const t0 = performance.now()
      Promise.all([totals(clause), shotsWhere(clause, PLOT_LIMIT)])
        .then(([t, rows]) => {
          if (cancelled) return
          setSummary(t)
          setShots(rows)
          // The inspect panel survives a re-query: it describes a shot that
          // was picked, and with filters applying live, yanking it away on
          // every edit would be hostile. Picking a new shot replaces it.
          console.info(`${Math.round(performance.now() - t0)}ms for ${rows.length} shots`)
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

  if (status === 'loading') {
    return (
      <div className="grid min-h-screen place-items-center bg-ink px-6 text-panel">
        <div className="text-center">
          <div className="font-mono text-[15px]">{message}</div>
          <div className="mt-2 font-mono text-[12px] text-panel/55">
            First load downloads DuckDB, about 30MB
          </div>
        </div>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="grid min-h-screen place-items-center p-8">
        <div className="max-w-2xl">
          <h1 className="mb-2 text-lg font-semibold text-ink">Could not start</h1>
          <pre className="overflow-auto rounded-[3px] border border-ink/15 bg-ink p-4 font-mono text-xs leading-relaxed text-[#d7e3d8]">
            {message}
          </pre>
        </div>
      </div>
    )
  }

  /** Add a filter from a clicked value; it runs with everything else. */
  const clickToFilter = (field: FieldKey, value: string | number | boolean) => {
    setFilters(addFilter(filters, filterFor(field, value)))
  }

  const truncated = summary.shots > shots.length

  return (
    /*
     * The shell is a fixed-height desk on desktop: masthead, filter band,
     * then everything else is pitch and panel, side by side, with no page
     * scroll. On small screens it relaxes back into a scrolling column.
     */
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      {/*
        * The masthead is a broadcast graphics bar: ink band, title left,
        * the totals as one running sentence of figures on the right.
        */}
      <header className="shrink-0 bg-ink text-panel">
        <div className="mx-auto flex max-w-6xl flex-wrap items-baseline justify-between gap-x-10 gap-y-1 px-6 py-3">
          <h1 className="text-lg font-bold tracking-tight">StatsBomb shot explorer</h1>
          <p className="font-mono text-[13px] leading-6 text-panel/85 sm:text-right">
            {summary.shots.toLocaleString()} shots
            {truncated && (
              <span className="text-panel/55">
                {' '}
                (first {shots.length.toLocaleString()} plotted)
              </span>
            )}
            . <span className="text-accent">{summary.goals.toLocaleString()} goals</span>,{' '}
            {summary.conversion.toFixed(2)}% converted, mean xG{' '}
            {summary.meanXg != null ? summary.meanXg.toFixed(3) : 'n/a'}.
          </p>
        </div>
      </header>

      <FilterBar
        filters={filters}
        competitions={allCompetitions}
        options={options}
        where={where}
        onChange={setFilters}
        onClear={() => setFilters([])}
      />

      <main className="relative mx-auto flex min-h-0 w-full flex-1 flex-col p-2">
        {/*
          * The pitch gets the whole screen; the inspect panel floats over it
          * and only while a shot is picked. Clicking off the shot — anywhere
          * on the pitch that is not a dot — minimises the panel rather than
          * discarding it, so the handle can bring the same shot straight back.
          */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <Pitch
            shots={shots}
            onShotClick={(i) => {
              setSelected(shots[i] ?? null)
              setPanelOpen(true)
            }}
            onPitchClick={() => setPanelOpen(false)}
          />
        </div>

        <ShotPanel
          shot={selected}
          open={panelOpen}
          onFilter={clickToFilter}
          onExpand={() => setPanelOpen(true)}
          onClose={() => setPanelOpen(false)}
        />
      </main>
    </div>
  )
}

export default App
