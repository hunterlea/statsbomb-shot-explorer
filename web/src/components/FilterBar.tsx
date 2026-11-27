import { useEffect, useState } from 'react'
import {
  FIELDS,
  describeFilter,
  filterFor,
  filterToSql,
  removeFilter,
  updateFilter,
  type FieldKey,
  type Filter,
  type Operator,
} from '../filters'
import { prettyName } from '../queries'
import type { GroupCount } from '../types'

type Props = {
  filters: Filter[]
  competitions: GroupCount[]
  /** The real values in each closed-list column, for the dropdowns. */
  options: Record<string, string[]>
  /** The SQL the pitch is currently running, shown in the editor. */
  where: string | null
  onChange: (next: Filter[]) => void
  onClear: () => void
}

const ALL_FIELDS = Object.keys(FIELDS) as FieldKey[]

/** Columns with a short closed list, so a dropdown beats a text box. */
const DROPDOWN_FIELDS: Partial<Record<FieldKey, string>> = {
  bodyPart: 'body_part',
  shotType: 'shot_type',
  outcome: 'outcome',
  playPattern: 'play_pattern',
  competition: 'competition',
}

/**
 * The filter band and the single-condition editor it opens.
 *
 * One popover, one condition: it edits whichever badge you clicked, or the
 * fresh one "+ filter" just started, and every change runs the query
 * immediately — there is nothing to apply and nothing to run. The debounce
 * lives in App, so a burst of typing still settles into one query.
 *
 * The popover is pinned to the right of the band, directly under
 * "+ filter", and closes on a click outside or Escape. A brand-new
 * condition abandoned before it has a value is dropped on the way out, so a
 * stray click never leaves a dead chip behind. Clear all sits in the band
 * itself and appears the moment there is anything to clear.
 */
export function FilterBar({
  filters,
  competitions,
  options,
  where,
  onChange,
  onClear,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  /** The condition "+ filter" opened, until it is finished or abandoned. */
  const [newId, setNewId] = useState<string | null>(null)

  const editing = editingId ? (filters.find((f) => f.id === editingId) ?? null) : null

  /** End editing, dropping a brand-new condition that never got a value. */
  const finishEditing = () => {
    if (editing && editingId !== null && editingId === newId && filterToSql(editing) === null) {
      onChange(removeFilter(filters, editingId))
    }
    setEditingId(null)
    setNewId(null)
  }

  // The editor closes on a click anywhere outside it, or on Escape. Controls
  // inside the band carry data-filter-ui, so clicking another badge switches
  // the edit rather than closing and reopening.
  useEffect(() => {
    if (editingId === null) return

    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('[data-filter-ui]')) return
      finishEditing()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finishEditing()
    }

    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [editingId, finishEditing])

  /** Open the editor on an existing condition, swapping out an abandoned new one. */
  const switchEditing = (id: string) => {
    if (id === editingId) return
    if (editing && editingId !== null && editingId === newId && filterToSql(editing) === null) {
      onChange(removeFilter(filters, editingId))
    }
    setEditingId(id)
    setNewId(null)
  }

  /** Start a fresh condition and open it: field first, value when ready. */
  const startAdding = () => {
    const base =
      editing && editingId !== null && editingId === newId && filterToSql(editing) === null
        ? removeFilter(filters, editingId)
        : filters
    const seed: Filter = { ...filterFor('xG', ''), value: '' }
    onChange([...base, seed])
    setEditingId(seed.id)
    setNewId(seed.id)
  }

  const removeOne = (id: string) => {
    onChange(removeFilter(filters, id))
    if (editingId === id) setEditingId(null)
    if (newId === id) setNewId(null)
  }

  const clearAll = () => {
    onClear()
    setEditingId(null)
    setNewId(null)
  }

  const editingIndex = editing ? filters.findIndex((f) => f.id === editing.id) : -1

  return (
    <div className="sticky top-0 z-20 border-b border-ink/15 bg-panel">
      <div className="mx-auto max-w-6xl px-6 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filters.map((filter) => (
            <span
              key={filter.id}
              data-filter-ui
              data-active={filter.id === editingId}
              className={`chip flex items-center gap-0.5 py-0.5 pl-1.5 pr-0.5 text-[11px] ${
                filterToSql(filter) === null ? 'border-dashed' : ''
              }`}
            >
              {/* The badge itself opens the editor; only the × removes. */}
              <button
                type="button"
                onClick={() => switchEditing(filter.id)}
                title={`Edit: ${describeFilter(filter)}`}
                className="max-w-44 truncate text-left"
              >
                {describeFilter(filter)}
              </button>
              <button
                type="button"
                onClick={() => removeOne(filter.id)}
                className="grid size-3.5 place-items-center rounded-[2px] text-ink-soft transition-colors hover:bg-ink/15 hover:text-ink"
                aria-label={`Remove ${describeFilter(filter)}`}
              >
                ×
              </button>
            </span>
          ))}

          {filters.length === 0 && (
            <span className="text-[13px] text-ink-soft">
              No filters. Click any value on the page to add one.
            </span>
          )}

          {/* Both controls stay pinned right, and the popover hangs off them
              whichever badge opened it. */}
          <div className="relative ml-auto flex items-center gap-1.5" data-filter-ui>
            {filters.length > 0 && (
              <button type="button" className="chip" onClick={clearAll}>
                Clear all
              </button>
            )}
            <button
              type="button"
              className="chip"
              onClick={startAdding}
              data-active={editingId !== null && editingId === newId}
              aria-expanded={editingId !== null}
            >
              + filter
            </button>

            {editing && (
              <div className="popover absolute top-full right-0 z-30 mt-2 max-h-[calc(100dvh-9rem)] w-[30rem] max-w-[calc(100vw-3rem)] overflow-y-auto p-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-[13px] font-semibold">
                    {editingId === newId ? 'New condition' : 'Edit condition'}
                  </h2>
                  {filters.length > 1 && editingIndex >= 0 && (
                    <span className="font-mono text-[11px] text-ink-soft">
                      {editingIndex + 1} of {filters.length}
                    </span>
                  )}
                </div>

                <WorksheetRow
                  filter={editing}
                  first={editingIndex === 0}
                  competitions={competitions}
                  options={options}
                  onChange={(patch) => onChange(updateFilter(filters, editing.id, patch))}
                  onRemove={() => removeOne(editing.id)}
                />

                {/*
                  * The SQL the pitch is actually running. It used to live in
                  * the inspect panel's empty state; with the panel now
                  * floating over the pitch only while a shot is picked, the
                  * editor is the one place the query is always in view.
                  */}
                {where && (
                  <details className="mt-3 border-t border-ink/10 pt-3">
                    <summary className="cursor-pointer text-[11px] font-semibold text-ink-soft">
                      The SQL behind this
                    </summary>
                    <pre className="mt-2 overflow-auto rounded-[3px] bg-ink p-3 font-mono text-[11px] leading-relaxed text-[#d7e3d8]">
                      {`SELECT ...\nFROM shots s\nJOIN matches m USING (match_id)\nWHERE ${where}`}
                    </pre>
                    <p className="mt-2 text-[11px] text-ink-soft">
                      The totals and the pitch both use this, so they always
                      describe the same rows.
                    </p>
                  </details>
                )}

                <p className="mt-3 border-t border-ink/10 pt-3 text-[11px] leading-4 text-ink-soft">
                  Shot locations from the StatsBomb open data, queried in the
                  browser with DuckDB.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** One condition's controls: AND/OR, field, operator, value. Editable in place. */
function WorksheetRow({
  filter,
  first,
  competitions,
  options,
  onChange,
  onRemove,
}: {
  filter: Filter
  first: boolean
  competitions: GroupCount[]
  options: Record<string, string[]>
  onChange: (patch: Partial<Filter>) => void
  onRemove: () => void
}) {
  const spec = FIELDS[filter.field]
  const valid = filterToSql(filter) !== null

  // Closed-list columns get a dropdown of the values that actually exist, so
  // there are no typos and the available options are visible.
  const dropdownColumn = DROPDOWN_FIELDS[filter.field]
  const dropdownOptions =
    filter.field === 'competition'
      ? competitions.map((c) => c.label)
      : dropdownColumn
        ? options[dropdownColumn]
        : undefined

  return (
    <div className="ws-row">
      {/* The word that joins this condition to the one before it. Meaningless
          on the first, so it sits there greyed rather than hidden. */}
      <select
        value={filter.conjunction}
        onChange={(e) => onChange({ conjunction: e.target.value as 'AND' | 'OR' })}
        className="w-[3.4rem] shrink-0 cursor-pointer rounded-[2px] bg-ink/8 px-1.5 py-0.5 font-mono text-[11px] text-ink disabled:cursor-default disabled:text-ink/40"
        aria-label="Combine with"
        disabled={first}
      >
        <option value="AND">AND</option>
        <option value="OR">OR</option>
      </select>

      <select
        value={filter.field}
        onChange={(e) => {
          // Changing field keeps the value where it makes sense, but the
          // operator may not be legal for the new field. The cast widens the
          // const tuple's `includes` back to the general Operator type.
          const next = FIELDS[e.target.value as FieldKey]
          const operator = (next.operators as readonly Operator[]).includes(
            filter.operator,
          )
            ? filter.operator
            : next.operators[0]
          onChange({ field: e.target.value as FieldKey, operator })
        }}
        className="max-w-40 shrink-0 rounded-[2px] px-1.5 py-0.5 text-[13px] font-semibold"
        aria-label="Field"
      >
        {ALL_FIELDS.map((key) => (
          <option key={key} value={key}>
            {FIELDS[key].label}
          </option>
        ))}
      </select>

      <select
        value={filter.operator}
        onChange={(e) => onChange({ operator: e.target.value as Operator })}
        className="shrink-0 rounded-[2px] bg-ink/8 px-1.5 py-0.5 font-mono text-[11px] text-ink"
        aria-label="Operator"
      >
        {spec.operators.map((op) => (
          <option key={op} value={op}>
            {op}
          </option>
        ))}
      </select>

      {dropdownOptions ? (
        <select
          value={filter.value}
          onChange={(e) => onChange({ value: e.target.value })}
          className="field min-w-24 flex-1 cursor-pointer px-2 py-0.5"
          aria-label="Value"
        >
          <option value="">choose...</option>
          {dropdownOptions.map((o) => (
            <option key={o} value={o}>
              {prettyName(o)}
            </option>
          ))}
        </select>
      ) : spec.kind === 'boolean' ? (
        <select
          value={filter.value}
          onChange={(e) => onChange({ value: e.target.value })}
          className="field min-w-24 flex-1 cursor-pointer px-2 py-0.5"
          aria-label="Value"
        >
          <option value="">choose...</option>
          <option value="true">yes</option>
          <option value="false">no</option>
        </select>
      ) : (
        <input
          value={filter.value}
          onChange={(e) => onChange({ value: e.target.value })}
          placeholder={spec.kind === 'number' ? '0.10' : 'value'}
          className="field min-w-24 flex-1 px-2 py-0.5 font-mono text-[12px]"
          aria-label="Value"
        />
      )}

      {filter.operator === 'between' && (
        <>
          <span className="font-mono text-[11px] text-ink-soft">and</span>
          <input
            value={filter.value2 ?? ''}
            onChange={(e) => onChange({ value2: e.target.value })}
            placeholder="0.5"
            className="field w-20 px-2 py-0.5 font-mono text-[12px]"
            aria-label="Upper value"
          />
        </>
      )}

      {/* An incomplete condition is the only warning this gets: it simply
          never reaches the SQL until it has a value. */}
      {!valid && (
        <span className="font-mono text-[11px] text-ink-soft">needs a value</span>
      )}

      <button
        type="button"
        onClick={onRemove}
        className="ml-auto grid size-6 shrink-0 place-items-center rounded-[2px] text-ink-soft transition-colors hover:bg-ink/10 hover:text-ink"
        aria-label="Remove condition"
      >
        ×
      </button>
    </div>
  )
}
