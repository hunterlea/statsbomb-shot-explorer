import { useRef, useState } from 'react'
import { addValue, fieldSpec, filterToSql, pillCount, type FieldKey, type Filter } from '@/models/filters'
import { PlusIcon } from '@/components/icons/icons'
import { FilterRow } from './FilterRow'
import { GenderControl } from './GenderControl'
import { ListPicker } from './ListPicker'
import { Pills } from './Pills'
import { SearchBox } from './SearchBox'
import { ShotSetControl } from './ShotSetControl'
import { OWN_SECTION, type Options, type Ranges, SUGGESTION_FIELD } from './constants'

export type PanelProps = {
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
  // A half-filled row filters nothing yet, so it is not counted.
  const applied = others.filter((f) => filterToSql(f) != null).length

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* The scrollbar's room is kept even when nothing scrolls, so opening a
          list never changes the width of everything in the panel. */}
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        <div className="flex flex-col gap-2 pt-3 pr-0.5 pb-3 pl-3">
          <SearchBox
            filters={filters}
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
            <h3 className="m-0 text-[13px] font-semibold text-chalk/85">Other filters</h3>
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
          Add filters
          {applied > 0 && <span className="badge ml-1">{applied}</span>}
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
