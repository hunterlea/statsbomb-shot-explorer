import { filterOnField, setTicked, shownValue, splitList, type FieldKey, type Filter } from '@/domain/filters'
import { Icon } from '@/components/icons/icons'
import { Checklist } from './Checklist'
import { PLURAL } from './constants'

/** "All teams", "Liverpool", "3 teams", "All except Penalty". */
export function summary(field: FieldKey, filters: Filter[]): string {
  const plural = PLURAL[field]
  const f = filterOnField(filters, field)
  const values = f ? splitList(f.value) : []
  if (!f || !values.length) return 'All'
  const one = (v: string) => shownValue(field, v)
  if (f.operator === 'noneOf') return `All except ${values.length === 1 ? one(values[0]!) : `${values.length} ${plural ?? 'values'}`}`
  return values.length === 1 ? one(values[0]!) : `${values.length} ${plural ?? 'values'}`
}

/** A dropdown of a field's values, with search, select all, deselect all and invert. */
export function ListPicker({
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
