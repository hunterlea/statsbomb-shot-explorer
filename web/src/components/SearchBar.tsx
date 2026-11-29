import { useEffect, useRef, useState } from 'react'
import {
  FIELDS,
  chipValue,
  filterOnField,
  menuFields,
  setFieldFilter,
  type FieldKey,
  type FieldSpec,
  type Filter,
  type Operator,
} from '../filters'
import { prettyName, searchSuggestions, type Suggestion } from '../queries'
import { hasPredictions } from '../db/duck'

/** What the bar has open: the field menu, or the editor for one field. */
export type Editing =
  | { kind: 'menu' }
  | { kind: 'edit'; field: FieldKey; preset?: string; fromShot?: boolean }
  | null

type Props = {
  filters: Filter[]
  search: string
  /** The real values of each closed-list field, for the checklists. */
  options: Partial<Record<FieldKey, string[]>>
  editing: Editing
  onEditing: (next: Editing) => void
  onSearch: (text: string) => void
  onChange: (next: Filter[]) => void
}

/** Fields edited as a checklist of real values. */
const LIST_FIELDS: FieldKey[] = [
  'competition',
  'season',
  'bodyPart',
  'shotType',
  'outcome',
  'playPattern',
  'excludedReason',
]

type EditorKind = 'list' | 'text' | 'range' | 'boolean'

function editorKind(field: FieldKey): EditorKind {
  const spec: FieldSpec = FIELDS[field]
  if (LIST_FIELDS.includes(field)) return 'list'
  if (spec.kind === 'number') return 'range'
  if (spec.kind === 'boolean') return 'boolean'
  return 'text'
}

const KIND_WORD: Record<EditorKind, string> = {
  list: 'list',
  text: 'text',
  range: 'range',
  boolean: 'yes or no',
}

/**
 * The search and filter bar.
 *
 * A search box, the two filters almost everyone wants (competition and
 * season) as their own buttons, every other applied filter as a yellow chip,
 * and "Add filter", which opens a menu of fields and then an editor for the
 * one picked. Each field holds at most one filter; editing it replaces it.
 */
export function SearchBar({ filters, search, options, editing, onEditing, onSearch, onChange }: Props) {
  const rowRef = useRef<HTMLDivElement>(null)

  // Bring the bar into view when something opens it from further down the
  // page, such as a chip in the shot sheet.
  useEffect(() => {
    if (editing) rowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [editing])

  const close = () => onEditing(null)
  const chips = filters.filter(
    (f) => f.field !== 'competition' && f.field !== 'season' && f.field !== 'inModelSet' && f.field !== 'dataSplit',
  )
  const comp = filterOnField(filters, 'competition')
  const season = filterOnField(filters, 'season')
  const anything = filters.length > 0 || search.trim() !== ''

  return (
    <div
      role="search"
      ref={rowRef}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && editing) close()
      }}
      className={`relative flex flex-wrap items-center gap-2 rounded-xl border border-chalk/20 bg-grass-deep/30 p-2 ${
        editing ? 'z-30' : ''
      }`}
    >
      {editing && (
        <button
          type="button"
          tabIndex={-1}
          onClick={close}
          aria-label="Close the filter menu"
          className="fixed inset-0 z-[1] cursor-default border-0 bg-transparent p-0"
        />
      )}

      <SearchBox
        value={search}
        onChange={onSearch}
        onFocus={() => {
          if (editing) close()
        }}
      />

      <DropdownButton
        label={`Competition: ${comp ? chipValue(comp) : 'All'}`}
        active={!!comp}
        expanded={editing?.kind === 'edit' && editing.field === 'competition'}
        onClick={() => onEditing({ kind: 'edit', field: 'competition' })}
      />
      <DropdownButton
        label={`Season: ${season ? chipValue(season) : 'All'}`}
        active={!!season}
        expanded={editing?.kind === 'edit' && editing.field === 'season'}
        onClick={() => onEditing({ kind: 'edit', field: 'season' })}
      />
      <ShotSetControl filters={filters} onChange={onChange} />

      {chips.map((f) => (
        <span key={f.id} className="inline-flex h-10 items-center overflow-hidden rounded-lg bg-yellow text-[14px] text-ink">
          <button
            type="button"
            className="chip h-10 max-w-72 truncate pr-1 pl-3"
            onClick={() => onEditing({ kind: 'edit', field: f.field })}
          >
            <span className="text-yellow-ink">{FIELDS[f.field].label}:</span> <strong>{chipValue(f)}</strong>
          </button>
          <button
            type="button"
            className="chip grid h-10 w-9 place-items-center"
            onClick={() => onChange(setFieldFilter(filters, f.field, null))}
            aria-label={`Remove the ${FIELDS[f.field].label} filter`}
          >
            <CrossIcon />
          </button>
        </span>
      ))}

      <button
        type="button"
        onClick={() => onEditing({ kind: 'menu' })}
        aria-expanded={editing?.kind === 'menu'}
        className="grass-btn border-dashed border-chalk/50 bg-transparent"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Add filter
      </button>

      {anything && (
        <button
          type="button"
          onClick={() => {
            onSearch('')
            onChange([])
            close()
          }}
          className="h-10 rounded-lg px-2 text-[14px] text-chalk underline underline-offset-[3px]"
        >
          Clear all
        </button>
      )}

      {editing?.kind === 'menu' && (
        <div
          role="menu"
          aria-label="Filter by"
          className="absolute top-14 right-2 z-[2] w-[min(340px,calc(100%-16px))] overflow-hidden rounded-xl border border-line bg-white text-ink shadow-[0_16px_40px_rgba(6,20,11,0.35)]"
        >
          <div className="max-h-[60vh] overflow-y-auto p-1.5">
            {menuFields().map(({ group, fields }, gi) => (
              <div key={group} className={gi ? 'mt-1 border-t border-rule pt-1' : ''}>
                <div className="px-2 pt-2 pb-1 text-[12px] font-semibold text-muted">{group}</div>
                {fields.map((field) => (
                  <button
                    key={field}
                    type="button"
                    role="menuitem"
                    className="chalk-btn flex h-[38px] w-full items-center justify-between rounded-md px-2 text-left text-[14px]"
                    onClick={() => onEditing({ kind: 'edit', field })}
                  >
                    {FIELDS[field].label}
                    <span className="text-[13px] text-[#5b6f61]">
                      {filterOnField(filters, field) ? 'applied' : KIND_WORD[editorKind(field)]}
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {editing?.kind === 'edit' && (
        <Editor
          key={`${editing.field}:${editing.preset ?? ''}`}
          field={editing.field}
          preset={editing.preset}
          fromShot={!!editing.fromShot}
          current={filterOnField(filters, editing.field)}
          options={options[editing.field] ?? []}
          onCancel={close}
          onApply={(next) => {
            onChange(setFieldFilter(filters, editing.field, next))
            close()
          }}
        />
      )}
    </div>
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
    `h-8 rounded-md px-3 text-[13px] font-semibold transition-colors ${
      active ? 'bg-yellow text-ink' : 'text-chalk hover:bg-chalk/15'
    }`

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Which shots to show" className="flex gap-0.5 rounded-lg border border-chalk/35 bg-chalk/10 p-[3px]">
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
        <div role="group" aria-label="Training or test shots" className="flex gap-0.5 rounded-lg border border-chalk/35 bg-chalk/10 p-[3px]">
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
    </div>
  )
}

/**
 * The search box, with names from the data suggested as you type. Picking a
 * suggestion searches for that exact name.
 */
function SearchBox({
  value,
  onChange,
  onFocus,
}: {
  value: string
  onChange: (text: string) => void
  onFocus: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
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
          // Nothing to suggest when the only match is what is already typed.
          const same = rows.length === 1 && rows[0]!.value.toLowerCase() === q.toLowerCase()
          setFound(same ? [] : rows)
          setActive(-1)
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
    onChange(s.value)
    setOpen(false)
  }

  return (
    <div className="relative z-[3] flex min-w-0 flex-[1_1_260px]">
      <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-chalk/35 bg-chalk/10 px-3 text-chalk">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="shrink-0">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <span className="sr-only">Search shots</span>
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
            onChange(e.target.value)
            setOpen(true)
          }}
          onFocus={() => {
            setOpen(true)
            onFocus()
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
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
            } else if (e.key === 'Escape') {
              e.stopPropagation()
              setOpen(false)
            }
          }}
          placeholder="Search a player, team or competition"
          className="on-grass min-w-0 flex-1 border-0 bg-transparent text-[14px] text-chalk outline-none"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('')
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
          className="absolute top-12 right-0 left-0 m-0 list-none overflow-hidden rounded-xl border border-line bg-white p-1.5 text-ink shadow-[0_16px_40px_rgba(6,20,11,0.35)]"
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
                {s.kind} · <span className="num">{s.shots.toLocaleString()}</span> shots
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
      className={`grass-btn max-w-72 ${active ? 'border-yellow' : ''}`}
    >
      <span className="truncate">{label}</span>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="shrink-0">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  )
}

function CrossIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

type NextFilter = { operator: Operator; value: string; value2?: string } | null

/** The editor for one field: a checklist, a text box, a range or yes/no. */
function Editor({
  field,
  preset,
  fromShot,
  current,
  options,
  onCancel,
  onApply,
}: {
  field: FieldKey
  preset?: string
  fromShot: boolean
  current?: Filter
  options: string[]
  onCancel: () => void
  onApply: (next: NextFilter) => void
}) {
  const spec: FieldSpec = FIELDS[field]
  const kind = editorKind(field)

  const initialList = (): string[] => {
    const sel =
      current?.operator === 'anyOf'
        ? current.value.split(',').map((v) => v.trim()).filter(Boolean)
        : current?.operator === '='
          ? [current.value]
          : []
    if (preset != null && !sel.includes(preset)) sel.push(preset)
    return sel
  }
  const initialRange = (): [string, string] => {
    if (preset != null) return [preset, preset]
    if (!current) return ['', '']
    if (current.operator === 'between') return [current.value, current.value2 ?? '']
    if (current.operator === '>=' || current.operator === '>') return [current.value, '']
    if (current.operator === '<=' || current.operator === '<') return ['', current.value]
    return [current.value, current.value]
  }

  const [selected, setSelected] = useState<string[]>(initialList)
  const [text, setText] = useState(preset ?? (current?.operator === 'contains' ? current.value : (current?.value ?? '')))
  const [[from, to], setRange] = useState<[string, string]>(initialRange)
  const [flag, setFlag] = useState<string>(preset ?? current?.value ?? 'true')

  // Selected values first, so a value brought in from a shot is visible even
  // when the list is long.
  const listed = [...selected.filter((v) => !options.includes(v)), ...options]

  const build = (): NextFilter => {
    switch (kind) {
      case 'list':
        return selected.length ? { operator: 'anyOf', value: selected.join(',') } : null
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
      role="dialog"
      aria-label={`${spec.label} filter`}
      className="absolute top-14 right-2 z-[2] flex w-[min(380px,calc(100%-16px))] flex-col gap-3.5 rounded-xl border border-line bg-white p-4 text-ink shadow-[0_16px_40px_rgba(6,20,11,0.35)]"
    >
      <div className="flex flex-col gap-0.5">
        <span className="font-display text-[22px] font-bold">{spec.label}</span>
        <span className="text-[13px] text-muted">{spec.hint}</span>
      </div>

      {fromShot && (
        <span className="self-start rounded-full bg-yellow-soft px-2.5 py-0.5 text-[12px] font-semibold text-yellow-ink">
          From the selected shot
        </span>
      )}

      {kind === 'list' && (
        <div className="flex max-h-[300px] flex-col gap-0.5 overflow-y-auto">
          {listed.length === 0 && <span className="text-[13px] text-muted">No values found.</span>}
          {listed.map((o) => {
            const on = selected.includes(o)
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
                  onChange={() => setSelected((cur) => (on ? cur.filter((v) => v !== o) : [...cur, o]))}
                  className="size-[18px] accent-grass"
                />
                {prettyName(o)}
              </label>
            )
          })}
        </div>
      )}

      {kind === 'text' && (
        <label className="flex flex-col gap-1.5 text-[13px] text-muted">
          {spec.label} contains
          <input
            type="text"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onApply(build())
            }}
            className="h-[38px] rounded-lg border-2 border-grass px-2.5 text-[14px] text-ink outline-none"
          />
        </label>
      )}

      {kind === 'range' && (
        <div className="flex items-end gap-2">
          <label className="flex flex-1 flex-col gap-1.5 text-[13px] text-muted">
            From{unit}
            <input
              type="number"
              step="any"
              value={from}
              onChange={(e) => setRange([e.target.value, to])}
              className="num h-[38px] rounded-lg border border-[#c9d6cc] px-2.5 text-[14px] text-ink"
            />
          </label>
          <label className="flex flex-1 flex-col gap-1.5 text-[13px] text-muted">
            To{unit}
            <input
              type="number"
              step="any"
              value={to}
              onChange={(e) => setRange([from, e.target.value])}
              className="num h-[38px] rounded-lg border-2 border-grass px-2.5 text-[14px] text-ink"
            />
          </label>
        </div>
      )}

      {kind === 'boolean' && (
        <div role="group" aria-label="Condition" className="flex gap-1 rounded-lg bg-rule p-[3px]">
          {[
            ['true', 'Yes'],
            ['false', 'No'],
          ].map(([v, label]) => (
            <button
              key={v}
              type="button"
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
            className="chalk-btn mr-auto h-[38px] rounded-lg px-3 text-[14px] font-semibold text-ink-soft underline underline-offset-[3px]"
          >
            Remove
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          className="chalk-btn h-[38px] rounded-lg border border-[#c9d6cc] bg-white px-3.5 text-[14px] font-semibold"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onApply(build())}
          className="h-[38px] rounded-lg bg-grass px-3.5 text-[14px] font-semibold text-chalk"
        >
          {current ? 'Update filter' : 'Add filter'}
        </button>
      </div>
    </div>
  )
}
