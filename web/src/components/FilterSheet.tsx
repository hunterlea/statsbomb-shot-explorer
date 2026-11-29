import { useEffect, useMemo, useRef, useState } from 'react'
import {
  addValue,
  blankFilter,
  featureColumn,
  featureField,
  fieldSpec,
  filterOnField,
  isFeatureKey,
  numberLimits,
  pickerGroups,
  pillCount,
  removeValue,
  setFieldFilter,
  setTicked,
  shownValue,
  splitList,
  tickedValues,
  type FieldKey,
  type Filter,
} from '../filters'
import { GROUPS, type GroupId } from '../features'
import { prettyName, searchSuggestions, type Suggestion } from '../queries'
import { hasPredictions } from '../db/duck'
import { CheckIcon, CrossIcon, Icon, PlusIcon, SearchIcon } from './icons'

/**
 * The filters.
 *
 * On a desktop they sit in a panel to the left of the pitch, as tall as the
 * pitch. On a phone the same panel slides in from the left. "Add filter"
 * opens a second sheet with every other field and all 54 model features;
 * each one added gets a row in the panel to set it.
 *
 * Every change applies at once.
 */

/** Fields with their own section in the panel, so the sheet leaves them out. */
export const OWN_SECTION: FieldKey[] = ['gender', 'competition', 'season', 'team', 'player', 'inModelSet', 'dataSplit']

/** Which field a search suggestion filters. */
const SUGGESTION_FIELD: Record<Suggestion['kind'], FieldKey> = {
  Team: 'team',
  Player: 'player',
  Competition: 'competition',
}

const PLURAL: Partial<Record<FieldKey, string>> = {
  competition: 'competitions',
  season: 'seasons',
  team: 'teams',
  player: 'players',
}

export type Options = Partial<Record<FieldKey, string[]>>
export type Ranges = Partial<Record<FieldKey, [number, number, boolean]>>

type PanelProps = {
  filters: Filter[]
  onChange: (next: Filter[]) => void
  /** The real values of each list field, for the checklists. */
  options: Options
  /** The lowest and highest value of each number field. */
  ranges: Ranges
  onAddFilter: () => void
  searchRef?: React.RefObject<HTMLInputElement | null>
}

/** Everything in the panel, below its title. */
export function FilterPanel({ filters, onChange, options, ranges, onAddFilter, searchRef }: PanelProps) {
  const [open, setOpen] = useState<FieldKey | null>(null)
  const ownRef = useRef<HTMLInputElement>(null)
  const toggle = (f: FieldKey) => setOpen((cur) => (cur === f ? null : f))
  const others = filters.filter((f) => !OWN_SECTION.includes(f.field))

  // No headings: each control says what it is. The lists carry their name
  // inside the button, and "More filters" stays pinned at the bottom.
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* The scrollbar's room is kept even when nothing scrolls, so opening a
          list never changes the width of everything in the panel. */}
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        <div className="flex flex-col gap-2 pt-3 pr-0.5 pb-3 pl-3">
          <SearchBox
            inputRef={searchRef ?? ownRef}
            onPick={(s) => onChange(addValue(filters, SUGGESTION_FIELD[s.kind], s.value))}
            onFocus={() => setOpen(null)}
          />
          <ShotSetControl filters={filters} onChange={onChange} />
          <GenderControl filters={filters} onChange={onChange} />
          {(['competition', 'season', 'team', 'player'] as const).map((field) => (
            <div key={field} className="flex flex-col gap-1.5">
              <ListPicker
                field={field}
                label={fieldSpec(field).label}
                filters={filters}
                onChange={onChange}
                options={options[field] ?? []}
                open={open === field}
                onToggle={() => toggle(field)}
              />
              <Pills field={field} filters={filters} onChange={onChange} />
            </div>
          ))}
        </div>

        {others.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-chalk/20 pt-2.5 pr-0.5 pb-3 pl-3">
            <h3 className="m-0 text-[13px] font-semibold text-chalk/85">More filters</h3>
            {others.map((f) => (
              <FilterRow
                key={f.id}
                filter={f}
                filters={filters}
                onChange={onChange}
                options={options[f.field] ?? []}
                range={ranges[f.field]}
                open={open === f.field}
                onToggle={() => toggle(f.field)}
              />
            ))}
          </div>
        )}
      </div>

      <div className="flex-none border-t border-chalk/25 bg-grass-deep/30 px-3 py-2.5">
        <button
          type="button"
          onClick={onAddFilter}
          aria-haspopup="dialog"
          className="grass-btn h-11 w-full justify-center border-dashed border-chalk/60 bg-transparent font-semibold"
        >
          <PlusIcon />
          More filters
          {others.length > 0 && <span className="badge ml-1">{others.length}</span>}
        </button>
      </div>
    </div>
  )
}

/** The panel beside the pitch on a desktop: title, clear, and the panel. */
export function DockedFilters(props: PanelProps & { className?: string; style?: React.CSSProperties }) {
  const { filters, onChange, className = '', style } = props
  const applied = pillCount(filters)
  return (
    <aside
      aria-labelledby="filters-title-docked"
      role="search"
      className={`flex flex-col overflow-hidden rounded-xl border-2 border-chalk/55 bg-grass-deep/35 text-chalk ${className}`}
      style={style}
    >
      <div className="flex flex-none items-center gap-2 border-b border-chalk/20 py-1 pr-1.5 pl-3">
        <h2 id="filters-title-docked" className="m-0 font-display text-[24px] font-bold">
          Filters
        </h2>
        {applied > 0 && <span className="badge px-2">{applied} applied</span>}
        <button
          type="button"
          disabled={filters.length === 0}
          onClick={() => onChange([])}
          className="link-btn ml-auto text-chalk"
        >
          Clear all
        </button>
      </div>
      <FilterPanel {...props} />
    </aside>
  )
}

/**
 * The panel as a sheet from the left, for phones, over a dimmed page.
 * "Show N shots" only closes it.
 */
export function FilterDrawer({
  open,
  onClose,
  shotCount,
  ...props
}: PanelProps & { open: boolean; onClose: () => void; shotCount: number }) {
  const { filters, onChange } = props
  const searchRef = useRef<HTMLInputElement>(null)
  const applied = pillCount(filters)
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => searchRef.current?.focus(), 30)
    return () => window.clearTimeout(t)
  }, [open])
  return (
    <Drawer open={open} onClose={onClose} label="Close filters" titleId="filters-title" width="min(380px,100vw)">
      <div className="flex min-h-[52px] flex-none items-center gap-2 py-1.5 pr-1.5 pl-4">
        <h2 id="filters-title" className="m-0 font-display text-[24px] font-bold">
          Filters
        </h2>
        {applied > 0 && <span className="badge px-2">{applied} applied</span>}
        <CloseButton label="Close filters" onClick={onClose} />
      </div>
      <FilterPanel {...props} searchRef={searchRef} />
      <div className="flex flex-none items-center gap-3 border-t border-chalk/20 bg-panel-foot px-4 pt-3 pb-4">
        <button
          type="button"
          disabled={filters.length === 0}
          onClick={() => onChange([])}
          className="link-btn text-chalk"
        >
          Clear all
        </button>
        <button type="button" onClick={onClose} className="btn-primary flex-1">
          Show {shotCount.toLocaleString()} {shotCount === 1 ? 'shot' : 'shots'}
        </button>
      </div>
    </Drawer>
  )
}

/** A sheet from the left over a dimmed page, with Escape and a focus trap. */
function Drawer({
  open,
  onClose,
  label,
  titleId,
  width,
  z = 60,
  children,
}: {
  open: boolean
  onClose: () => void
  label: string
  titleId: string
  width: string
  z?: number
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !ref.current) return
    const focusable = [
      ...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select, [tabindex]:not([tabindex="-1"])'),
    ].filter((el) => el.offsetParent !== null)
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (!first || !last) return
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div
      aria-hidden={!open}
      className="fixed inset-0"
      style={{
        zIndex: z,
        visibility: open ? 'visible' : 'hidden',
        pointerEvents: open ? 'auto' : 'none',
        transition: `visibility 0s linear ${open ? '0s' : '.25s'}`,
      }}
    >
      <button
        type="button"
        tabIndex={-1}
        onClick={onClose}
        aria-label={label}
        className="slide absolute inset-0 border-0 bg-grass-deep/55 p-0"
        style={{ opacity: open ? 1 : 0 }}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="slide absolute inset-y-0 left-0 flex flex-col border-r-[3px] border-yellow bg-panel text-chalk shadow-sheet-left"
        style={{ width, transform: open ? 'none' : 'translateX(-105%)' }}
      >
        {children}
      </div>
    </div>
  )
}

function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="icon-btn on-grass ml-auto">
      <CrossIcon size={20} />
    </button>
  )
}

/**
 * Every field that is not in the panel already, and all 54 model features
 * by group. Each one switches a row in the panel on or off.
 */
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

  type Item = { field: FieldKey; label: string; hint: string; mono: boolean }
  const groups = useMemo(() => {
    const has = (field: FieldKey) => {
      const col = featureColumn(field)
      return !col || !columns || columns.has(col)
    }
    return pickerGroups(OWN_SECTION).map(({ group, fields }) => {
      const items: Item[] =
        group in GROUPS
          ? GROUPS[group as GroupId].features.map((f) => ({ field: featureField(f), label: f.name, hint: f.description, mono: true }))
          : fields.map((field) => ({ field, label: fieldSpec(field).label, hint: fieldSpec(field).hint, mono: false }))
      return { group, items: items.filter((i) => has(i.field)) }
    })
  }, [columns])

  const needle = q.trim().toLowerCase()
  const added = filters.filter((f) => !OWN_SECTION.includes(f.field)).length

  return (
    <Drawer open={open} onClose={onClose} label="Close" titleId="add-filter-title" width="min(440px,100vw)" z={70}>
      <div className="flex min-h-[52px] flex-none items-center gap-2 py-1.5 pr-1.5 pl-4">
        <h2 id="add-filter-title" className="m-0 font-display text-[24px] font-bold">
          Add filters
        </h2>
        <CloseButton label="Close" onClick={onClose} />
      </div>
      <div className="flex-none px-4 pb-3">
        <label className="flex h-10 items-center gap-2 rounded-lg border border-chalk/35 bg-chalk/10 px-3 focus-within:border-2 focus-within:border-yellow focus-within:px-[11px]">
          <SearchIcon />
          <span className="sr-only">Find a field or feature</span>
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
            placeholder="Find a field or feature"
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
                          <span className={`truncate font-semibold ${i.mono ? 'font-mono text-[13px]' : 'text-[14px]'}`}>{i.label}</span>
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

/** The icon button that opens the filters on a phone, with a count. */
export function FilterButton({
  count,
  expanded,
  onClick,
  buttonRef,
  className = '',
}: {
  count: number
  expanded: boolean
  onClick: () => void
  buttonRef?: React.Ref<HTMLButtonElement>
  className?: string
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-haspopup="dialog"
      aria-label={count ? `Filters, ${count} applied` : 'Filters'}
      title="Filters"
      className={`grass-btn relative size-11 flex-none justify-center rounded-control border-2 bg-grass-deep/35 p-0 sm:size-14 sm:rounded-xl ${
        count ? 'border-yellow' : 'border-chalk/55'
      } ${className}`}
    >
      <Icon size={20}>
        <path d="M4 6h16M7 12h10M10 18h4" />
      </Icon>
      {count > 0 && (
        <span
          aria-hidden="true"
          className="badge absolute -top-2 -right-2 shadow-[0_0_0_2px_var(--color-grass)]"
        >
          {count}
        </span>
      )}
    </button>
  )
}

// The docked panel is narrow, so "Not modelled" drops to 13px there.
const segment = (active: boolean) =>
  `h-8 min-w-0 flex-1 whitespace-nowrap rounded-md px-1.5 text-[14px] font-semibold transition-colors lg:text-[13px] ${
    active ? 'bg-yellow text-ink' : 'text-chalk hover:bg-chalk/15'
  }`
const segmentGroup = 'flex w-full gap-0.5 rounded-lg border border-chalk/35 bg-chalk/10 p-[3px]'

/** All, men's or women's competitions. */
function GenderControl({ filters, onChange }: { filters: Filter[]; onChange: (next: Filter[]) => void }) {
  const f = filterOnField(filters, 'gender')
  const picked = f?.operator === 'anyOf' ? splitList(f.value) : []
  const current = picked.length === 1 ? picked[0] : 'all'
  return (
    <div role="group" aria-label="Men or women" className={segmentGroup}>
      {(
        [
          ['all', 'Both'],
          ['male', "Men's"],
          ['female', "Women's"],
        ] as const
      ).map(([v, label]) => (
        <button
          key={v}
          type="button"
          aria-pressed={current === v}
          onClick={() => onChange(setFieldFilter(filters, 'gender', v === 'all' ? null : { operator: 'anyOf', value: v }))}
          className={segment(current === v)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** One removable pill per value picked, or left out, on a field. */
function Pills({ field, filters, onChange }: { field: FieldKey; filters: Filter[]; onChange: (next: Filter[]) => void }) {
  const f = filterOnField(filters, field)
  if (!f || (f.operator !== 'anyOf' && f.operator !== 'noneOf')) return null
  const values = splitList(f.value)
  if (!values.length) return null
  const not = f.operator === 'noneOf'
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {values.map((v) => (
        <li key={v} className="max-w-full">
          <Pill label={`${not ? 'Not ' : ''}${shownValue(field, v)}`} onRemove={() => onChange(removeValue(filters, field, v))} />
        </li>
      ))}
    </ul>
  )
}

function Pill({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span title={label} className="inline-flex h-8 max-w-full items-center rounded-full bg-chalk pl-3 text-[14px] font-semibold text-ink">
      <span className="min-w-0 truncate">{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label}`}
        className="chip ml-0.5 grid size-8 flex-none place-items-center rounded-full text-ink-soft hover:bg-ink/10"
      >
        <CrossIcon size={12} />
      </button>
    </span>
  )
}

/** "All teams", "Liverpool", "3 teams", "All except Penalty". */
function summary(field: FieldKey, filters: Filter[]): string {
  const plural = PLURAL[field]
  const f = filterOnField(filters, field)
  const values = f ? splitList(f.value) : []
  if (!f || !values.length) return 'All'
  const one = (v: string) => shownValue(field, v)
  if (f.operator === 'noneOf') return `All except ${values.length === 1 ? one(values[0]!) : `${values.length} ${plural ?? 'values'}`}`
  return values.length === 1 ? one(values[0]!) : `${values.length} ${plural ?? 'values'}`
}

/** A dropdown of a field's values, with search, select all, deselect all and invert. */
function ListPicker({
  field,
  label,
  filters,
  onChange,
  options,
  open,
  onToggle,
  keepRow = false,
  trailing,
  mono = false,
}: {
  field: FieldKey
  /** The field's name, shown inside the button. */
  label?: string
  filters: Filter[]
  onChange: (next: Filter[]) => void
  options: string[]
  open: boolean
  onToggle: () => void
  /** Leave an empty filter rather than none, so the row stays. */
  keepRow?: boolean
  /** Shown beside the button, such as a remove button. */
  trailing?: React.ReactNode
  /** The label is a model feature's name. */
  mono?: boolean
}) {
  const f = filterOnField(filters, field)
  const active = !!f && splitList(f.value).length > 0
  return (
    <>
      <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        title={label}
        className={`grass-btn h-[38px] min-w-0 flex-1 gap-2 ${active || open ? 'border-yellow' : ''}`}
      >
        {label && <span className={`min-w-0 truncate text-left text-chalk/85 ${mono ? 'font-mono text-[13px]' : ''}`}>{label}</span>}
        <span className={`ml-auto max-w-[60%] flex-none truncate text-right ${active ? 'font-semibold' : ''}`}>{summary(field, filters)}</span>
        <Icon size={16} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M6 9l6 6 6-6" />
        </Icon>
      </button>
      {trailing}
      </div>
      {open && (
        <Checklist
          field={field}
          filters={filters}
          options={options}
          onChange={(ticked, all) => onChange(setTicked(filters, field, ticked, all, keepRow))}
          onDone={onToggle}
        />
      )}
    </>
  )
}

/**
 * Tick values on or off, applied at once. A search narrows the list, and
 * the three actions work on what the search shows.
 */
function Checklist({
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
  // Ticking every value is the same as no filter, which would show as
  // nothing ticked. The last ticks made here are kept to show, for as long
  // as the filter is still the one they made.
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
            placeholder={`Search ${all.length.toLocaleString()} ${PLURAL[field] ?? 'values'}`}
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
          title="Swap ticked and unticked, such as every outcome but Goal"
          onClick={() => emit([...ticked.filter((v) => !shownSet.has(v)), ...shown.filter((v) => !on.has(v))])}
        >
          Invert
        </button>
        <span className="num ml-auto pr-1 text-[12px] text-muted">
          {ticked.length.toLocaleString()} of {all.length.toLocaleString()}
        </span>
      </div>
      <div className="thin-scroll flex max-h-[260px] flex-col gap-px overflow-y-auto">
        {shown.length === 0 && <span className="px-2 py-1 text-[13px] text-muted">{all.length ? 'Nothing matches.' : 'No values found.'}</span>}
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

/**
 * One added filter in the panel, on one line: its name, its control and a
 * remove button. A list opens its checklist underneath.
 */
function FilterRow({
  filter,
  filters,
  onChange,
  options,
  range,
  open,
  onToggle,
}: {
  filter: Filter
  filters: Filter[]
  onChange: (next: Filter[]) => void
  options: string[]
  range?: [number, number, boolean]
  open: boolean
  onToggle: () => void
}) {
  const spec = fieldSpec(filter.field)
  const mono = isFeatureKey(filter.field)
  const remove = (
    <button
      type="button"
      onClick={() => onChange(setFieldFilter(filters, filter.field, null))}
      aria-label={`Remove the ${spec.label} filter`}
      className="grid size-8 flex-none place-items-center rounded-md text-chalk/80 hover:bg-chalk/15 hover:text-chalk"
    >
      <CrossIcon size={12} />
    </button>
  )
  if (spec.kind === 'text') {
    return (
      <div className="flex flex-col gap-1.5">
        <ListPicker
          field={filter.field}
          label={spec.label}
          mono={mono}
          filters={filters}
          onChange={onChange}
          options={options}
          open={open}
          onToggle={onToggle}
          keepRow
          trailing={remove}
        />
      </div>
    )
  }
  const name = (
    <span title={`${spec.label}: ${spec.hint}`} className={`min-w-0 flex-1 truncate ${mono ? 'font-mono text-[13px]' : 'text-[14px]'}`}>
      {spec.label}
    </span>
  )
  if (spec.kind === 'boolean') {
    return (
      <div className="flex items-center gap-1">
      <div className="flex h-[38px] min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-chalk/35 bg-chalk/10 pr-1 pl-3">
        {name}
        <div role="group" aria-label={spec.label} className="flex flex-none gap-0.5 rounded-md bg-chalk/10 p-0.5">
          {(
            [
              ['true', 'Yes'],
              ['false', 'No'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={filter.value === v}
              onClick={() => onChange(setFieldFilter(filters, filter.field, { operator: 'is', value: filter.value === v ? '' : v }))}
              className={`h-7 rounded px-2.5 text-[13px] font-semibold ${filter.value === v ? 'bg-yellow text-ink' : 'text-chalk hover:bg-chalk/15'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {remove}
      </div>
    )
  }
  return (
    <div className="flex items-center gap-1">
      <div className="flex h-[38px] min-w-0 flex-1 items-center gap-1 rounded-lg border border-chalk/35 bg-chalk/10 pr-1 pl-3">
        {name}
        <RangeRow filter={filter} filters={filters} onChange={onChange} range={range} />
      </div>
      {remove}
    </div>
  )
}

/** The comparisons a number filter can make, as symbols, the way Grafana shows them. */
type Op = '=' | '!=' | '<' | '<=' | '>' | '>=' | 'between' | 'notBetween'

/**
 * Worded as Grafana's "Filter data by values" conditions (Is greater, Is
 * lower or equal, Is between and so on), with the minute saying before and
 * after instead.
 */
function opMenu(words?: readonly [string, string]): { op: Op; symbol: string; label: string }[] {
  const time = !!words
  return [
    { op: 'between', symbol: '↔', label: 'Is between' },
    { op: 'notBetween', symbol: '↮', label: 'Is not between' },
    { op: '<', symbol: '<', label: time ? 'Is before' : 'Is lower' },
    { op: '<=', symbol: '≤', label: time ? 'Is before or at' : 'Is lower or equal' },
    { op: '>', symbol: '>', label: time ? 'Is after' : 'Is greater' },
    { op: '>=', symbol: '≥', label: time ? 'Is after or at' : 'Is greater or equal' },
    { op: '=', symbol: '=', label: 'Is equal' },
    { op: '!=', symbol: '≠', label: 'Is not equal' },
  ]
}

/**
 * A number on one line: a symbol button that opens a small menu of
 * comparisons, then one box, or two for a range. Applied as it is typed; a
 * half-filled range filters nothing yet.
 */
function RangeRow({
  filter,
  filters,
  onChange,
  range,
}: {
  filter: Filter
  filters: Filter[]
  onChange: (next: Filter[]) => void
  range?: [number, number, boolean]
}) {
  const spec = fieldSpec(filter.field)
  const menu = opMenu(spec.words)
  const op = (menu.some((m) => m.op === filter.operator) ? filter.operator : 'between') as Op
  const current = menu.find((m) => m.op === op)!
  const two = op === 'between' || op === 'notBetween'
  const a = filter.value
  const b = filter.value2 ?? ''
  const [menuAt, setMenuAt] = useState<{ top: number; left: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const set = (next: Op, lo: string, hi: string) =>
    onChange(
      setFieldFilter(filters, filter.field, next === 'between' || next === 'notBetween' ? { operator: next, value: lo, value2: hi } : { operator: next, value: lo }),
    )

  // Close the menu on a click elsewhere, Escape, or a scroll.
  useEffect(() => {
    if (!menuAt) return
    const close = (e: Event) => {
      if (e instanceof MouseEvent && (menuRef.current?.contains(e.target as Node) || btnRef.current?.contains(e.target as Node))) return
      setMenuAt(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setMenuAt(null)
      btnRef.current?.focus()
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('scroll', close, true)
    document.addEventListener('keydown', onKey, true)
    menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('scroll', close, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [menuAt])

  const lim = numberLimits(filter.field, range)
  const fmt = (n: number) => String(Number.isInteger(n) ? n : Number(n.toFixed(2)))
  const unit = spec.unit ? ` ${spec.unit}` : ''
  const span = lim.min != null && lim.max != null ? `${fmt(lim.min)} to ${fmt(lim.max)}${unit}` : ''
  // A number typed outside the range is pulled back into it on leaving the box.
  const clamp = (v: string) => {
    const n = Number(v)
    if (!v.trim() || !Number.isFinite(n)) return v
    const lo = lim.min ?? -Infinity
    const hi = lim.max ?? Infinity
    return n < lo ? String(lo) : n > hi ? String(hi) : v
  }
  const limits = { min: lim.min, max: lim.max, step: lim.step, title: span ? `From ${span}, in steps of ${lim.step}` : undefined }
  const box =
    'num h-7 w-[54px] min-w-0 flex-none rounded-md border border-chalk/35 bg-chalk/10 px-1.5 text-[13px] text-chalk on-grass outline-none focus:border-yellow [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={!!menuAt}
        aria-label={`Comparison: ${current.label}`}
        title={current.label}
        onClick={() => {
          if (menuAt) return setMenuAt(null)
          const r = btnRef.current?.getBoundingClientRect()
          if (r) setMenuAt({ top: r.bottom + 4, left: r.left })
        }}
        className={`grid h-7 w-8 flex-none place-items-center rounded-md border text-[15px] leading-none font-bold ${
          menuAt ? 'border-yellow bg-chalk/20' : 'border-chalk/35 bg-chalk/10 hover:bg-chalk/20'
        }`}
      >
        {current.symbol}
      </button>
      <input
        type="number"
        aria-label={two ? `From${unit}` : `${current.label}${unit}`}
        value={a}
        {...limits}
        placeholder={lim.min != null && lim.max != null ? fmt(two || op.startsWith('>') ? lim.min : lim.max) : ''}
        onChange={(e) => set(op, e.target.value, b)}
        onBlur={() => clamp(a) !== a && set(op, clamp(a), b)}
        className={box}
      />
      {two && (
        <>
          <span aria-hidden="true" className="text-[13px] text-chalk/80">–</span>
          <input
            type="number"
            aria-label={`To${unit}`}
            value={b}
            {...limits}
            placeholder={lim.max != null ? fmt(lim.max) : ''}
            onChange={(e) => set(op, a, e.target.value)}
            onBlur={() => clamp(b) !== b && set(op, a, clamp(b))}
            className={box}
          />
        </>
      )}
      {menuAt && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Compare"
          className="fixed z-[80] flex w-[190px] flex-col rounded-lg border border-line bg-card p-1 text-ink shadow-popover"
          style={{ top: menuAt.top, left: menuAt.left }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
            e.preventDefault()
            const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
            const i = items.indexOf(document.activeElement as HTMLElement)
            items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
          }}
        >
          {menu.map((m) => (
            <button
              key={m.op}
              type="button"
              role="menuitemradio"
              aria-checked={m.op === op}
              onClick={() => {
                const nowTwo = m.op === 'between' || m.op === 'notBetween'
                // A range keeps both numbers; one box keeps the first.
                set(m.op, a, nowTwo ? (two ? b : a) : '')
                setMenuAt(null)
                btnRef.current?.focus()
              }}
              className={`chalk-btn flex h-8 items-center gap-2.5 rounded-md px-2 text-left text-[14px] ${m.op === op ? 'bg-yellow-soft font-semibold' : ''}`}
            >
              <span aria-hidden="true" className="w-5 text-center text-[15px] font-bold">
                {m.symbol}
              </span>
              {m.label}
            </button>
          ))}
        </div>
      )}
    </>
  )
}

/**
 * Quick switches for the modelling set: all shots, only the modelled ones, or
 * only the ones outside it. Among the modelled, training or test.
 */
function ShotSetControl({ filters, onChange }: { filters: Filter[]; onChange: (next: Filter[]) => void }) {
  const modelled = filterOnField(filters, 'inModelSet')?.value
  const split = filterOnField(filters, 'dataSplit')?.value
  const current = modelled === 'true' ? 'true' : modelled === 'false' ? 'false' : 'all'

  const setModelled = (v: 'true' | 'false' | null) => {
    let next = setFieldFilter(filters, 'inModelSet', v ? { operator: 'is', value: v } : null)
    // The split only means something among modelled shots.
    if (v !== 'true') next = setFieldFilter(next, 'dataSplit', null)
    onChange(next)
  }

  return (
    <>
      <div role="group" aria-label="Which shots to show" className={segmentGroup}>
        {(
          [
            ['all', 'All shots', () => setModelled(null)],
            ['true', 'Modelled', () => setModelled('true')],
            ['false', 'Not modelled', () => setModelled('false')],
          ] as const
        ).map(([v, label, go]) => (
          <button key={v} type="button" aria-pressed={current === v} onClick={go} className={segment(current === v)}>
            {label}
          </button>
        ))}
      </div>

      {hasPredictions && current === 'true' && (
        <div role="group" aria-label="Training or test shots" className={segmentGroup}>
          {(
            [
              [undefined, 'Both'],
              ['train', 'Training'],
              ['test', 'Test'],
            ] as const
          ).map(([v, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={(split ?? undefined) === v}
              onClick={() => onChange(setFieldFilter(filters, 'dataSplit', v ? { operator: '=', value: v } : null))}
              className={segment((split ?? undefined) === v)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  )
}

/**
 * The search box. It filters nothing by itself: it finds teams, players and
 * competitions, and picking one adds an exact-match pill, so "Liverpool"
 * never brings in "Liverpool WFC".
 */
function SearchBox({
  inputRef,
  onPick,
  onFocus,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>
  onPick: (s: Suggestion) => void
  onFocus: () => void
}) {
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [found, setFound] = useState<Suggestion[]>([])
  const [active, setActive] = useState(-1)

  useEffect(() => {
    const q = value.trim()
    if (!q) {
      setFound([])
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      searchSuggestions(q)
        .then((rows) => {
          if (cancelled) return
          setFound(rows)
          setActive(rows.length ? 0 : -1)
        })
        .catch((err: unknown) => console.error('suggestions failed', err))
    }, 120)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [value])

  const boxRef = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ top: number; left: number } | null>(null)
  const shown = open && found.length > 0
  // Keep the list under the box while the panel or page scrolls.
  useEffect(() => {
    if (!shown) return
    const place = () => {
      const r = boxRef.current?.getBoundingClientRect()
      if (!r) return
      setAt({ top: r.bottom + 6, left: Math.min(r.left, window.innerWidth - Math.min(340, window.innerWidth - 32) - 16) })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [shown])
  const choose = (s: Suggestion) => {
    onPick(s)
    setValue('')
    setFound([])
    inputRef.current?.focus()
  }

  return (
    <div ref={boxRef} className="relative z-[3] w-full">
      <label className="flex h-10 min-w-0 items-center gap-2 rounded-lg border border-chalk/35 bg-chalk/10 px-3 text-chalk focus-within:border-2 focus-within:border-yellow focus-within:px-[11px]">
        <SearchIcon />
        <span className="sr-only">Search for a team, player or competition</span>
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={shown}
          aria-controls="search-suggestions"
          aria-autocomplete="list"
          aria-activedescendant={shown && active >= 0 ? `suggestion-${active}` : undefined}
          autoComplete="off"
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setOpen(true)
          }}
          onFocus={() => {
            setOpen(true)
            onFocus()
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && value) {
              // Clear the box first; a second Escape closes the sheet.
              e.preventDefault()
              setValue('')
              return
            }
            if (!shown) return
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((i) => (i + 1) % found.length)
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((i) => (i <= 0 ? found.length - 1 : i - 1))
            } else if (e.key === 'Enter' && active >= 0) {
              e.preventDefault()
              choose(found[active]!)
            }
          }}
          placeholder="Team, player or competition"
          className="on-grass min-w-0 flex-1 border-0 bg-transparent text-[14px] text-chalk outline-none"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              setValue('')
              inputRef.current?.focus()
            }}
            aria-label="Clear the search"
            className="-mr-1.5 grid size-7 shrink-0 place-items-center rounded-md text-chalk hover:bg-chalk/15"
          >
            <CrossIcon />
          </button>
        )}
      </label>

      {shown && (
        <ul
          id="search-suggestions"
          role="listbox"
          aria-label="Suggestions"
          // Fixed to the screen, not the panel, so the panel's scrolling edge
          // never cuts it off.
          style={at ? { top: at.top, left: at.left } : undefined}
          className="fixed z-[80] m-0 w-[min(340px,calc(100vw-32px))] list-none overflow-hidden rounded-xl border border-line bg-card p-1.5 text-ink shadow-popover"
        >
          {found.map((s, i) => (
            <li
              key={`${s.kind}:${s.value}`}
              id={`suggestion-${i}`}
              role="option"
              aria-selected={i === active}
              // Keep focus in the box so the click lands before the list closes.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(s)}
              onMouseEnter={() => setActive(i)}
              className={`flex min-h-[38px] cursor-pointer items-center gap-2.5 rounded-md px-2 text-[14px] ${
                i === active ? 'bg-yellow-soft' : ''
              }`}
            >
              <span className="min-w-0 flex-1 truncate">
                <Highlight text={s.kind === 'Competition' ? prettyName(s.value) : s.value} match={value.trim()} />
              </span>
              <span className="shrink-0 text-[12px] text-muted">
                {s.kind} · <span className="num">{s.shots.toLocaleString()}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** The text with the typed part in bold. */
function Highlight({ text, match }: { text: string; match: string }) {
  const at = match ? text.toLowerCase().indexOf(match.toLowerCase()) : -1
  if (at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <strong>{text.slice(at, at + match.length)}</strong>
      {text.slice(at + match.length)}
    </>
  )
}
