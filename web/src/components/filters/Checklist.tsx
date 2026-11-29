import { useMemo, useState } from 'react'
import {
  fieldSpec,
  filterOnField,
  setTicked,
  shownValue,
  splitList,
  tickedValues,
  type FieldKey,
  type Filter,
} from '../../filters'
import { SearchIcon } from '../ui/icons'
import { PLURAL } from './filterParts'
import { formatCount } from '../../utils/format'

/** A checklist of values; the actions work on what the search shows. */
export function Checklist({
  field,
  filters,
  options,
  onChange,
  onDone,
}: {
  field: FieldKey
  filters: Filter[]
  options: string[]
  onChange: (ticked: string[], all: string[]) => void
  onDone: () => void
}) {
  const [q, setQ] = useState('')
  const f = filterOnField(filters, field)
  const picked = f ? splitList(f.value) : []
  const all = useMemo(() => [...picked.filter((v) => !options.includes(v)), ...options], [options, f?.value])
  // Ticking everything is no filter, so the last ticks are kept to show while the filter is theirs.
  const [local, setLocal] = useState<string[] | null>(null)
  const made = local ? filterOnField(setTicked(filters, field, local, all, true), field) : undefined
  const current = f && f.value.trim() ? `${f.operator}:${f.value}` : ''
  const fresh = local !== null && (made && made.value.trim() ? `${made.operator}:${made.value}` : '') === current
  const ticked = fresh ? local : tickedValues(filters, field, all)
  const on = new Set(ticked)
  const needle = q.trim().toLowerCase()
  const shown = needle ? all.filter((v) => shownValue(field, v).toLowerCase().includes(needle)) : all
  // Seasons are a short list in order, so they get no search.
  const big = all.length > 12 && field !== 'season'

  const emit = (next: string[]) => {
    setLocal(next)
    onChange(next, all)
  }
  const shownSet = new Set(shown)
  const action = 'chalk-btn h-8 rounded-md px-2 text-[13px] font-semibold text-grass underline-offset-2 hover:underline'

  return (
    <div role="group" aria-label={`${fieldSpec(field).label} values`} className="flex flex-col gap-1.5 rounded-xl border border-line bg-card p-2 text-ink">
      {big && (
        <label className="flex h-9 items-center gap-2 rounded-lg border border-line-strong px-2.5 focus-within:border-2 focus-within:border-grass focus-within:px-[9px]">
          <SearchIcon />
          <span className="sr-only">Search {fieldSpec(field).label.toLowerCase()}</span>
          <input
            type="search"
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && q) {
                e.preventDefault()
                e.stopPropagation()
                setQ('')
              }
            }}
            placeholder={`Search ${formatCount(all.length)} ${PLURAL[field] ?? 'values'}`}
            className="min-w-0 flex-1 border-0 bg-transparent text-[14px] outline-none"
          />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-x-1">
        <button type="button" className={action} onClick={() => emit([...new Set([...ticked, ...shown])])}>
          Select all
        </button>
        <button type="button" className={action} onClick={() => emit(ticked.filter((v) => !shownSet.has(v)))}>
          Deselect all
        </button>
        <button
          type="button"
          className={action}
          title="Swap ticked and unticked, e.g. every outcome except Goal"
          onClick={() => emit([...ticked.filter((v) => !shownSet.has(v)), ...shown.filter((v) => !on.has(v))])}
        >
          Swap
        </button>
        <span className="num ml-auto pr-1 text-[12px] text-muted">
          {formatCount(ticked.length)} of {formatCount(all.length)}
        </span>
      </div>
      <div className="thin-scroll flex max-h-[260px] flex-col gap-px overflow-y-auto">
        {shown.length === 0 && <span className="px-2 py-1 text-[13px] text-muted">{all.length ? 'No matches' : 'No options'}</span>}
        {shown.map((o) => {
          const is = on.has(o)
          return (
            <label
              key={o}
              className={`chalk-btn flex min-h-[36px] flex-none cursor-pointer items-center gap-2.5 rounded-md px-2 text-[14px] ${is ? 'font-semibold' : ''}`}
              style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 36px' }}
            >
              <input
                type="checkbox"
                checked={is}
                onChange={() => emit(is ? ticked.filter((v) => v !== o) : [...ticked, o])}
                className="size-[18px] flex-none accent-grass"
              />
              <span className="min-w-0">{shownValue(field, o)}</span>
            </label>
          )
        })}
      </div>
      <button type="button" onClick={onDone} className="btn-primary btn-green self-end">
        Done
      </button>
    </div>
  )
}
