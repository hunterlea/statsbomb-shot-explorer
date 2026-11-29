import { useEffect, useMemo, useRef, useState } from 'react'
import {
  blankFilter,
  featureColumn,
  featureField,
  fieldSpec,
  filterOnField,
  pickerGroups,
  setFieldFilter,
  type FieldKey,
  type Filter,
} from '../../filters'
import { GROUPS, type GroupId } from '../../features'
import { CheckIcon, PlusIcon, SearchIcon } from '../ui/icons'
import { CloseButton, Drawer } from './Drawer'
import { OWN_SECTION } from './filterParts'

/** Every field not in the panel, and the model features by group, each switching a panel row. */
export function AddFilterSheet({
  open,
  onClose,
  filters,
  onChange,
  columns,
}: {
  open: boolean
  onClose: () => void
  filters: Filter[]
  onChange: (next: Filter[]) => void
  /** Columns on shots.parquet; a feature without one is left out. */
  columns: Set<string> | null
}) {
  const [q, setQ] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => inputRef.current?.focus(), 30)
    return () => window.clearTimeout(t)
  }, [open])

  type Item = { field: FieldKey; label: string; code?: string; hint: string }
  const groups = useMemo(() => {
    const has = (field: FieldKey) => {
      const col = featureColumn(field)
      return !col || !columns || columns.has(col)
    }
    return pickerGroups(OWN_SECTION).map(({ group, fields }) => {
      const items: Item[] =
        group in GROUPS
          ? GROUPS[group as GroupId].features.map((f) => ({ field: featureField(f), label: f.label, code: f.name, hint: f.description }))
          : fields.map((field) => ({ field, label: fieldSpec(field).label, hint: fieldSpec(field).hint }))
      return { group, items: items.filter((i) => has(i.field)) }
    })
  }, [columns])

  const needle = q.trim().toLowerCase()
  const added = filters.filter((f) => !OWN_SECTION.includes(f.field)).length

  return (
    <Drawer open={open} onClose={onClose} label="Close add filters" titleId="add-filter-title" width="min(440px,100vw)" z={70}>
      <div className="flex min-h-[52px] flex-none items-center gap-2 py-1.5 pr-1.5 pl-4">
        <h2 id="add-filter-title" className="m-0 font-display text-[24px] font-bold">
          Add filters
        </h2>
        <CloseButton label="Close add filters" onClick={onClose} />
      </div>
      <div className="flex-none px-4 pb-3">
        <label className="flex h-10 items-center gap-2 rounded-lg border border-chalk/35 bg-chalk/10 px-3 focus-within:border-2 focus-within:border-yellow focus-within:px-[11px]">
          <SearchIcon />
          <span className="sr-only">Search filters</span>
          <input
            ref={inputRef}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && q) {
                e.preventDefault()
                setQ('')
              }
            }}
            placeholder="Search filters"
            className="on-grass min-w-0 flex-1 border-0 bg-transparent text-[14px] text-chalk outline-none"
          />
        </label>
      </div>
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto border-t border-chalk/15 pb-6">
        {groups.map(({ group, items }) => {
          const shown = needle ? items.filter((i) => `${i.label} ${i.hint}`.toLowerCase().includes(needle)) : items
          if (!shown.length) return null
          const g = group in GROUPS ? GROUPS[group as GroupId] : null
          return (
            <div key={group} className="flex flex-col px-3 pt-3">
              <h3 className="m-0 flex items-center gap-2 px-1 pb-1.5 text-[13px] font-semibold text-chalk/90">
                {g && <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: g.colour, boxShadow: '0 0 0 1.5px rgba(246,248,241,.7)' }} />}
                {g ? g.label : group === 'Shot' ? 'The shot' : 'xG'}
              </h3>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {shown.map((i) => {
                  const on = !!filterOnField(filters, i.field)
                  return (
                    <li key={`${group}:${i.label}`}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange(setFieldFilter(filters, i.field, on ? null : blankFilter(i.field)))}
                        className={`chip flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left ${
                          on ? 'bg-chalk text-ink' : 'bg-chalk/10 text-chalk hover:bg-chalk/15'
                        }`}
                      >
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-[14px] font-semibold">{i.label}</span>
                          {i.code && <span className={`truncate font-mono text-[12px] ${on ? 'text-muted' : 'text-chalk/70'}`}>{i.code}</span>}
                          <span className={`text-[12px] leading-snug ${on ? 'text-muted' : 'text-chalk/80'}`}>{i.hint}</span>
                        </span>
                        <span
                          aria-hidden="true"
                          className={`grid size-7 flex-none place-items-center rounded-full ${on ? 'bg-grass text-chalk' : 'border border-chalk/50'}`}
                        >
                          {on ? <CheckIcon /> : <PlusIcon />}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
      <div className="flex flex-none items-center gap-3 border-t border-chalk/20 bg-panel-foot px-4 pt-3 pb-4">
        <span className="flex-1 text-[14px] text-chalk/85">
          {added} {added === 1 ? 'filter' : 'filters'} in the panel
        </span>
        <button type="button" onClick={onClose} className="btn-primary px-6">
          Done
        </button>
      </div>
    </Drawer>
  )
}
