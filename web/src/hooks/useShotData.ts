import { useEffect, useRef, useState } from 'react'
import { onLoadStage, openDb } from '@/data/duck'
import { rangesFor, shotColumns, shotsWhere, totals, valuesFor, type PlotShot } from '@/data/queries'
import { FEATURE_KEYS, FIELDS, featureColumn, fieldSpec, isListField, whereWithout, type FieldKey, type Filter } from '@/models/filters'
import type { Options, Ranges } from '@/screens/filters/constants'
import type { TotalCounts } from '@/screens/shot-map/Totals'
import type { Stage } from '@/app/Loading'

type Status = 'loading' | 'ready' | 'error'

/** Above this the map gets unreadable and sluggish. */
const PLOT_LIMIT = 20000

const NO_TOTALS: TotalCounts = { shots: 0, goals: 0, conversion: 0, meanXg: null }

/** Newest season first in the checklist. */
function tidy(values: Record<string, string[]>): Options {
  if (values.season) values.season.reverse()
  return values as Options
}

/**
 * Opens DuckDB and loads the filter options once, then fetches the totals and
 * the plotted shots for `where`, waiting 250 ms after a filter change. Each
 * list field's options follow the other filters (`filters`), so a checklist
 * only offers values that still have shots.
 */
export function useShotData(where: string, filters: Filter[]) {
  const [status, setStatus] = useState<Status>('loading')
  const [message, setMessage] = useState('')
  const [stage, setStage] = useState<Stage>('engine')
  const [options, setOptions] = useState<Options>({})
  const [ranges, setRanges] = useState<Ranges>({})
  const [columns, setColumns] = useState<Set<string> | null>(null)
  const [shots, setShots] = useState<PlotShot[]>([])
  const [summary, setSummary] = useState<TotalCounts>(NO_TOTALS)
  const [overall, setOverall] = useState<TotalCounts>(NO_TOTALS)
  const firstQuery = useRef(true)
  const firstOptions = useRef(true)
  // The list fields and their columns, known once the data is open.
  const [lists, setLists] = useState<Record<string, string>>({})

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
        setColumns(cols)
        setLists(lists)
        setOptions(tidy(values))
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

  // Each list field gets the values the other filters leave.
  const facetWhere: Record<string, string> = {}
  for (const k of Object.keys(lists)) facetWhere[k] = whereWithout(filters, k as FieldKey)
  const facetKey = JSON.stringify(facetWhere)

  useEffect(() => {
    if (status !== 'ready') return
    const wheres = JSON.parse(facetKey) as Record<string, string>
    // The first load already has every value; only narrow once a filter is on.
    if (firstOptions.current) {
      firstOptions.current = false
      if (Object.values(wheres).every((w) => w === 'TRUE')) return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      valuesFor(lists, wheres)
        .then((values) => {
          if (!cancelled) setOptions(tidy(values))
        })
        .catch((err: unknown) => console.error('filter options failed', err))
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [facetKey, status, lists])

  return { status, message, stage, options, ranges, columns, shots, summary, overall }
}
