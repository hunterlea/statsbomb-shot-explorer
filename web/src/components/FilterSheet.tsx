import { useEffect, useRef, useState } from 'react'
import {
  FIELDS,
  addValue,
  chipValue,
  filterOnField,
  menuFields,
  pillCount,
  removeValue,
  setFieldFilter,
  setValues,
  splitList,
  valuesOnField,
  type FieldKey,
  type FieldSpec,
  type Filter,
  type Operator,
} from '../filters'
import { prettyName, searchSuggestions, type Suggestion } from '../queries'
import { hasPredictions } from '../db/duck'

/** What the sheet has open inside it, if anything. */
export type Editing = { kind: 'menu' } | { kind: 'edit'; field: FieldKey; preset?: string; fromShot?: boolean } | null

/**
 * Fields filtered by exact values, one pill per value, ORed together. A pick
 * from a checklist or the search adds a pill; its x removes just that value.
 */
export const LIST_FIELDS: FieldKey[] = [
  'competition',
  'season',
  'team',
  'player',
  'bodyPart',
  'shotType',
  'outcome',
  'playPattern',
  'excludedReason',
]

/** Fields with their own section, so "More filters" leaves them out. */
const OWN_SECTION: FieldKey[] = ['competition', 'season', 'team', 'player', 'inModelSet', 'dataSplit']

/** Which field a search suggestion filters. */
const SUGGESTION_FIELD: Record<Suggestion['kind'], FieldKey> = {
  Team: 'team',
  Player: 'player',
  Competition: 'competition',
}

type Props = {
  open: boolean
  onClose: () => void
  filters: Filter[]
  onChange: (next: Filter[]) => void
  /** The real values of each closed-list field, for the checklists. */
  options: Partial<Record<FieldKey, string[]>>
  /** Shots matching the filters, for the "Show N shots" button. */
  shotCount: number
  editing: Editing
  onEditing: (next: Editing) => void
}

/**
 * The filters, in a sheet that slides in from the left over a dimmed page.
 *
 * The title and the search stay pinned; the sections scroll beneath them.
 * Every change applies straight away, so "Show N shots" only closes the sheet.
 */
export function FilterSheet({ open, onClose, filters, onChange, options, shotCount, editing, onEditing }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  // Focus the search as the sheet opens, unless something inside it was
  // asked for, such as an editor opened from the shot sheet.
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => {
      if (!editing) searchRef.current?.focus()
      else sheetRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }, 30)
    return () => window.clearTimeout(t)
  }, [open])

  // Escape closes what is open inside the sheet, then the sheet. Listened
  // for on the page, because removing a pill takes focus with it.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      if (editing) onEditing(null)
      else onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, editing, onEditing, onClose])

  // Keep the keyboard inside the sheet while it is open.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !sheetRef.current) return
    const focusable = [
      ...sheetRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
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

  const applied = pillCount(filters)
  const toggle = (field: FieldKey) =>
    onEditing(editing?.kind === 'edit' && editing.field === field ? null : { kind: 'edit', field })
  const editingField = editing?.kind === 'edit' ? editing.field : null

  return (
    <div
      aria-hidden={!open}
      className="fixed inset-0 z-[60]"
      style={{
        visibility: open ? 'visible' : 'hidden',
        pointerEvents: open ? 'auto' : 'none',
        transition: `visibility 0s linear ${open ? '0s' : '.25s'}`,
      }}
    >
      <button
        type="button"
        tabIndex={-1}
        onClick={onClose}
        aria-label="Close filters"
        className="slide absolute inset-0 border-0 bg-grass-deep/55 p-0"
        style={{ opacity: open ? 1 : 0 }}
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="filters-title"
        onKeyDown={onKeyDown}
        className="slide absolute inset-y-0 left-0 flex w-[min(380px,100vw)] flex-col border-r-[3px] border-yellow bg-[#17592f] text-chalk shadow-[12px_0_40px_rgba(6,20,11,0.45)]"
        style={{ transform: open ? 'none' : 'translateX(-105%)' }}
      >
        {/* Pinned: title and search. */}
        <div role="search" className="flex flex-none flex-col">
          <div className="flex min-h-[52px] items-center gap-2 py-1.5 pr-1.5 pl-4">
            <h2 id="filters-title" className="m-0 font-display text-[24px] font-bold">
              Filters
            </h2>
            {applied > 0 && (
              <span className="rounded-full bg-yellow px-2 py-0.5 text-[12px] font-bold text-ink">
                {applied} applied
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close filters"
              className="grass-btn ml-auto size-11 justify-center border-0 bg-transparent p-0"
            >
              <CrossIcon size={18} />
            </button>
          </div>
          <Section title="Search" first>
            <SearchBox
              inputRef={searchRef}
              onPick={(s) => onChange(addValue(filters, SUGGESTION_FIELD[s.kind], s.value))}
              onFocus={() => {
                if (editing) onEditing(null)
              }}
            />
          </Section>
        </div>

        {/* Scrolls: everything else. */}
        <div className="relative min-h-0 flex-1">
          <div className="h-full overflow-y-auto pb-6">
            <Section title="Shots">
              <ShotSetControl filters={filters} onChange={onChange} />
            </Section>

            {(['competition', 'season'] as const).map((field) => {
              const values = valuesOnField(filters, field)
              const word = field === 'competition' ? ['competition', 'competitions'] : ['season', 'seasons']
              const label = values.length
                ? `${values.length} ${values.length === 1 ? word[0] : word[1]}`
                : `All ${word[1]}`
              return (
                <Section key={field} title={FIELDS[field].label} note={values.length > 1 ? 'any of' : undefined}>
                  <DropdownButton
                    label={label}
                    active={values.length > 0}
                    expanded={editingField === field}
                    onClick={() => toggle(field)}
                  />
                  {editingField === field && (
                    <Checklist
                      field={field}
                      values={values}
                      options={options[field] ?? []}
                      onChange={(next) => onChange(setValues(filters, field, next))}
                      onDone={() => onEditing(null)}
                    />
                  )}
                  <Pills field={field} filters={filters} onChange={onChange} />
                </Section>
              )
            })}

            {(['team', 'player'] as const).map((field) => {
              const values = valuesOnField(filters, field)
              return (
                <Section key={field} title={FIELDS[field].label} note={values.length > 1 ? 'any of' : undefined}>
                  {values.length ? (
                    <Pills field={field} filters={filters} onChange={onChange} />
                  ) : (
                    <span className="text-[14px] text-chalk/85">Any {field}</span>
                  )}
                </Section>
              )
            })}

            <Section title="More filters">
              <MoreFilters
                filters={filters}
                options={options}
                editing={editing}
                onEditing={onEditing}
                onChange={onChange}
              />
            </Section>
          </div>
          {/* A soft fade says there is more below. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-b from-[#17592f]/0 to-[#17592f]"
          />
        </div>

        <div className="flex flex-none items-center gap-3 border-t border-chalk/20 bg-[#0f3d21] px-4 pt-3 pb-4">
          <button
            type="button"
            disabled={filters.length === 0}
            onClick={() => {
              onChange([])
              onEditing(null)
            }}
            className="h-12 flex-none px-2 text-[14px] text-chalk underline underline-offset-[3px] disabled:opacity-50"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={onClose}
            className="chip h-12 flex-1 rounded-[10px] bg-yellow text-[15px] font-bold text-ink"
          >
            Show {shotCount.toLocaleString()} {shotCount === 1 ? 'shot' : 'shots'}
          </button>
        </div>
      </div>
    </div>
  )
}

/** The icon button that opens the sheet, with a count of what is applied. */
export function FilterButton({
  count,
  expanded,
  onClick,
  buttonRef,
}: {
  count: number
  expanded: boolean
  onClick: () => void
  buttonRef?: React.Ref<HTMLButtonElement>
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
      className={`grass-btn relative size-11 flex-none justify-center rounded-[10px] border-2 bg-grass-deep/35 p-0 sm:size-14 sm:rounded-xl ${
        count ? 'border-yellow' : 'border-chalk/55'
      }`}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M4 6h16M7 12h10M10 18h4" />
      </svg>
      {count > 0 && (
        <span
          aria-hidden="true"
          className="num absolute -top-2.5 -right-2.5 h-[22px] min-w-[22px] rounded-full bg-yellow px-1.5 text-center text-[12px] leading-[22px] font-bold text-ink shadow-[0_0_0_2px_var(--color-grass)]"
        >
          {count}
        </span>
      )}
    </button>
  )
}

function Section({
  title,
  note,
  first,
  children,
}: {
  title: string
  note?: string
  first?: boolean
  children: React.ReactNode
}) {
  return (
    <div className={`flex flex-col gap-2 px-4 py-3 ${first ? '' : 'border-t border-chalk/15'}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="m-0 text-[15px] font-semibold tracking-[0.02em]">{title}</h3>
        {note && <span className="text-[13px] text-chalk/85">{note}</span>}
      </div>
      {children}
    </div>
  )
}

/** One removable pill per value on a field. */
function Pills({
  field,
  filters,
  onChange,
  prefix,
}: {
  field: FieldKey
  filters: Filter[]
  onChange: (next: Filter[]) => void
  prefix?: string
}) {
  const values = valuesOnField(filters, field)
  if (!values.length) return null
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {values.map((v) => (
        <li key={v} className="max-w-full">
          <Pill
            label={field === 'competition' ? prettyName(v) : v}
            prefix={prefix}
            onRemove={() => onChange(removeValue(filters, field, v))}
          />
        </li>
      ))}
    </ul>
  )
}

function Pill({
  label,
  prefix,
  onRemove,
  onEdit,
}: {
  label: string
  prefix?: string
  onRemove: () => void
  onEdit?: () => void
}) {
  const full = prefix ? `${prefix}: ${label}` : label
  const text = (
    <>
      {prefix && <span className="font-medium text-muted">{prefix}:</span>} {label}
    </>
  )
  return (
    <span title={full} className="inline-flex h-8 max-w-full items-center rounded-full bg-chalk pl-3 text-[14px] font-semibold text-ink">
      {onEdit ? (
        <button type="button" onClick={onEdit} className="chip min-w-0 truncate text-left" aria-label={`Edit ${full}`}>
          {text}
        </button>
      ) : (
        <span className="min-w-0 truncate">{text}</span>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${full}`}
        className="chip ml-0.5 grid size-8 flex-none place-items-center rounded-full text-ink-soft hover:bg-ink/10"
      >
        <CrossIcon size={12} />
      </button>
    </span>
  )
}

/**
 * Body part, play pattern, distance and the rest: a pill for each, then
 * "Add filter", which lists the fields and opens the editor for one.
 */
function MoreFilters({
  filters,
  options,
  editing,
  onEditing,
  onChange,
}: {
  filters: Filter[]
  options: Partial<Record<FieldKey, string[]>>
  editing: Editing
  onEditing: (next: Editing) => void
  onChange: (next: Filter[]) => void
}) {
  const others = filters.filter((f) => !OWN_SECTION.includes(f.field))
  const editingField = editing?.kind === 'edit' && !OWN_SECTION.includes(editing.field) ? editing.field : null

  return (
    <>
      {others.length > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {others.flatMap((f) => {
            const label = FIELDS[f.field].label
            if (f.operator === 'anyOf') {
              return splitList(f.value).map((v) => (
                <li key={`${f.id}:${v}`} className="max-w-full">
                  <Pill label={v} prefix={label} onRemove={() => onChange(removeValue(filters, f.field, v))} />
                </li>
              ))
            }
            return [
              <li key={f.id} className="max-w-full">
                <Pill
                  label={chipValue(f)}
                  prefix={label}
                  onEdit={() => onEditing({ kind: 'edit', field: f.field })}
                  onRemove={() => onChange(setFieldFilter(filters, f.field, null))}
                />
              </li>,
            ]
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={() => onEditing(editing?.kind === 'menu' ? null : { kind: 'menu' })}
        aria-expanded={editing?.kind === 'menu'}
        className="grass-btn h-9 max-w-[296px] self-start border-dashed border-chalk/60 bg-transparent"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Add filter
      </button>

      {editing?.kind === 'menu' && (
        <div role="menu" aria-label="Filter by" className="max-w-[296px] overflow-hidden rounded-xl border border-line bg-white p-1.5 text-ink">
          {menuFields().map(({ group, fields }, gi) => {
            const shown = fields.filter((f) => !OWN_SECTION.includes(f))
            if (!shown.length) return null
            return (
              <div key={group} className={gi ? 'mt-1 border-t border-rule pt-1' : ''}>
                <div className="px-2 pt-2 pb-1 text-[12px] font-semibold text-muted">{group}</div>
                {shown.map((field, i) => (
                  <button
                    key={field}
                    type="button"
                    role="menuitem"
                    data-autofocus={gi === 0 && i === 0 ? true : undefined}
                    className="chalk-btn flex h-[38px] w-full items-center justify-between rounded-md px-2 text-left text-[14px]"
                    onClick={() => onEditing({ kind: 'edit', field })}
                  >
                    {FIELDS[field].label}
                    {filterOnField(filters, field) && <span className="text-[13px] text-[#5b6f61]">applied</span>}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      )}

      {editingField &&
        (LIST_FIELDS.includes(editingField) ? (
          <Checklist
            field={editingField}
            values={valuesOnField(filters, editingField)}
            options={options[editingField] ?? []}
            onChange={(next) => onChange(setValues(filters, editingField, next))}
            onDone={() => onEditing(null)}
          />
        ) : (
          <Editor
            key={`${editingField}:${editing?.kind === 'edit' ? (editing.preset ?? '') : ''}`}
            field={editingField}
            preset={editing?.kind === 'edit' ? editing.preset : undefined}
            fromShot={editing?.kind === 'edit' && !!editing.fromShot}
            current={filterOnField(filters, editingField)}
            onCancel={() => onEditing(null)}
            onApply={(next) => {
              onChange(setFieldFilter(filters, editingField, next))
              onEditing(null)
            }}
          />
        ))}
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

  const segment = (active: boolean) =>
    `h-8 min-w-0 flex-1 whitespace-nowrap rounded-md px-2 text-[14px] font-semibold transition-colors ${
      active ? 'bg-yellow text-ink' : 'text-chalk hover:bg-chalk/15'
    }`
  const group = 'flex w-full max-w-[296px] gap-0.5 rounded-lg border border-chalk/35 bg-chalk/10 p-[3px]'

  return (
    <>
      <div role="group" aria-label="Which shots to show" className={group}>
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
        <div role="group" aria-label="Training or test shots" className={group}>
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

  const shown = open && found.length > 0
  const choose = (s: Suggestion) => {
    onPick(s)
    setValue('')
    setFound([])
    inputRef.current?.focus()
  }

  return (
    <div className="relative z-[3] w-full max-w-[296px]">
      <label className="flex h-10 min-w-0 items-center gap-2 rounded-lg border border-chalk/35 bg-chalk/10 px-3 text-chalk focus-within:border-2 focus-within:border-yellow focus-within:px-[11px]">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="shrink-0">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <span className="sr-only">Search a team, player or competition</span>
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
          placeholder="Search a team, player or competition"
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
          className="absolute top-12 right-0 left-0 m-0 w-[min(340px,calc(100vw-32px))] list-none overflow-hidden rounded-xl border border-line bg-white p-1.5 text-ink shadow-[0_16px_40px_rgba(6,20,11,0.35)]"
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

function DropdownButton({
  label,
  active,
  expanded,
  onClick,
}: {
  label: string
  active: boolean
  expanded: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      className={`grass-btn w-full max-w-[296px] justify-between ${active || expanded ? 'border-yellow' : ''}`}
    >
      <span className="truncate">{label}</span>
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
        className={`shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  )
}

/** Tick values on or off. Each tick applies at once and adds or removes a pill. */
function Checklist({
  field,
  values,
  options,
  onChange,
  onDone,
}: {
  field: FieldKey
  values: string[]
  options: string[]
  onChange: (next: string[]) => void
  onDone: () => void
}) {
  const spec: FieldSpec = FIELDS[field]
  // Picked values that are not in the list (from a link, say) still show.
  const listed = [...values.filter((v) => !options.includes(v)), ...options]

  return (
    <div
      role="group"
      aria-label={`${spec.label} filter`}
      className="flex max-w-[296px] flex-col gap-2 rounded-xl border border-line bg-white p-2 text-ink"
    >
      <div className="flex max-h-[280px] flex-col gap-0.5 overflow-y-auto">
        {listed.length === 0 && <span className="px-2 py-1 text-[13px] text-muted">No values found.</span>}
        {listed.map((o, i) => {
          const on = values.includes(o)
          return (
            <label
              key={o}
              className={`chalk-btn flex min-h-[38px] cursor-pointer items-center gap-2.5 rounded-md px-2 text-[14px] ${
                on ? 'bg-yellow-soft font-semibold' : ''
              }`}
            >
              <input
                type="checkbox"
                checked={on}
                data-autofocus={i === 0 ? true : undefined}
                onChange={() => onChange(on ? values.filter((v) => v !== o) : [...values, o])}
                className="size-[18px] flex-none accent-grass"
              />
              <span className="min-w-0">{prettyName(o)}</span>
            </label>
          )
        })}
      </div>
      <button
        type="button"
        onClick={onDone}
        className="h-[38px] self-end rounded-lg bg-grass px-4 text-[14px] font-semibold text-chalk"
      >
        Done
      </button>
    </div>
  )
}

function CrossIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

type NextFilter = { operator: Operator; value: string; value2?: string } | null

/** The editor for a field that is not a list: a range, yes or no, or text. */
function Editor({
  field,
  preset,
  fromShot,
  current,
  onCancel,
  onApply,
}: {
  field: FieldKey
  preset?: string
  fromShot: boolean
  current?: Filter
  onCancel: () => void
  onApply: (next: NextFilter) => void
}) {
  const spec: FieldSpec = FIELDS[field]
  const kind = spec.kind === 'number' ? 'range' : spec.kind === 'boolean' ? 'boolean' : 'text'

  const initialRange = (): [string, string] => {
    if (preset != null) return [preset, preset]
    if (!current) return ['', '']
    if (current.operator === 'between') return [current.value, current.value2 ?? '']
    if (current.operator === '>=' || current.operator === '>') return [current.value, '']
    if (current.operator === '<=' || current.operator === '<') return ['', current.value]
    return [current.value, current.value]
  }

  const [text, setText] = useState(preset ?? (current?.operator === 'contains' ? current.value : (current?.value ?? '')))
  const [[from, to], setRange] = useState<[string, string]>(initialRange)
  const [flag, setFlag] = useState<string>(preset ?? current?.value ?? 'true')

  const build = (): NextFilter => {
    switch (kind) {
      case 'text': {
        const t = text.trim()
        return t ? { operator: 'contains', value: t } : null
      }
      case 'boolean':
        return { operator: 'is', value: flag }
      case 'range': {
        const a = from.trim()
        const b = to.trim()
        if (a && b) return { operator: 'between', value: a, value2: b }
        if (a) return { operator: '>=', value: a }
        if (b) return { operator: '<=', value: b }
        return null
      }
    }
  }

  const unit = spec.unit ? ` (${spec.unit})` : ''

  return (
    <div
      role="group"
      aria-label={`${spec.label} filter`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) onApply(build())
      }}
      className="flex max-w-[296px] flex-col gap-3 rounded-xl border border-line bg-white p-3.5 text-ink"
    >
      <div className="flex flex-col gap-0.5">
        <span className="font-display text-[20px] font-bold">{spec.label}</span>
        <span className="text-[13px] text-muted">{spec.hint}</span>
      </div>

      {fromShot && (
        <span className="self-start rounded-full bg-yellow-soft px-2.5 py-0.5 text-[12px] font-semibold text-yellow-ink">
          From the selected shot
        </span>
      )}

      {kind === 'text' && (
        <label className="flex flex-col gap-1.5 text-[13px] text-muted">
          {spec.label} contains
          <input
            type="text"
            data-autofocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="h-[38px] rounded-lg border-2 border-grass px-2.5 text-[14px] text-ink outline-none"
          />
        </label>
      )}

      {kind === 'range' && (
        <div className="flex items-end gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-[13px] text-muted">
            From{unit}
            <input
              type="number"
              step="any"
              data-autofocus
              value={from}
              onChange={(e) => setRange([e.target.value, to])}
              className="num h-[38px] w-full rounded-lg border border-[#c9d6cc] px-2.5 text-[14px] text-ink"
            />
          </label>
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-[13px] text-muted">
            To{unit}
            <input
              type="number"
              step="any"
              value={to}
              onChange={(e) => setRange([from, e.target.value])}
              className="num h-[38px] w-full rounded-lg border border-[#c9d6cc] px-2.5 text-[14px] text-ink"
            />
          </label>
        </div>
      )}

      {kind === 'boolean' && (
        <div role="group" aria-label="Condition" className="flex gap-1 rounded-lg bg-rule p-[3px]">
          {[
            ['true', 'Yes'],
            ['false', 'No'],
          ].map(([v, label], i) => (
            <button
              key={v}
              type="button"
              data-autofocus={i === 0 ? true : undefined}
              aria-pressed={flag === v}
              onClick={() => setFlag(v!)}
              className={`flex-1 rounded-md py-[7px] text-[13px] font-semibold ${
                flag === v ? 'bg-white shadow-[0_1px_2px_rgba(0,0,0,0.12)]' : 'text-ink-soft'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="flex justify-end gap-2">
        {current && (
          <button
            type="button"
            onClick={() => onApply(null)}
            className="chalk-btn mr-auto h-[38px] rounded-lg px-2 text-[14px] font-semibold text-ink-soft underline underline-offset-[3px]"
          >
            Remove
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          className="chalk-btn h-[38px] rounded-lg border border-[#c9d6cc] bg-white px-3 text-[14px] font-semibold"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onApply(build())}
          className="h-[38px] rounded-lg bg-grass px-3 text-[14px] font-semibold text-chalk"
        >
          {current ? 'Update' : 'Add'}
        </button>
      </div>
    </div>
  )
}
