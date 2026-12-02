import { filterOnField, removeValue, shownValue, splitList, type FieldKey, type Filter } from '@/domain/filters'
import { CrossIcon } from '@/components/icons/icons'

/** One removable pill per value picked, or left out, on a field. */
export function Pills({ field, filters, onChange }: { field: FieldKey; filters: Filter[]; onChange: (next: Filter[]) => void }) {
  const f = filterOnField(filters, field)
  if (!f || (f.operator !== 'anyOf' && f.operator !== 'noneOf')) return null
  const values = splitList(f.value)
  if (!values.length) return null
  const not = f.operator === 'noneOf'
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {values.map((v) => (
        <li key={v} className="max-w-full">
          <Pill label={`${not ? 'Except ' : ''}${shownValue(field, v)}`} onRemove={() => onChange(removeValue(filters, field, v))} />
        </li>
      ))}
    </ul>
  )
}

export function Pill({ label, onRemove }: { label: string; onRemove: () => void }) {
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
