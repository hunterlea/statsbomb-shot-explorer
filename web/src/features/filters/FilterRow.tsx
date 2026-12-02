import { fieldSpec, setFieldFilter, type Filter } from '@/domain/filters'
import { CrossIcon } from '@/components/icons/icons'
import { ListPicker } from './ListPicker'
import { RangeRow } from './RangeRow'

/** One added filter in the panel: name, control and remove button. */
export function FilterRow({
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
    <span title={`${spec.label}: ${spec.hint}`} className="min-w-0 flex-1 truncate text-[14px]">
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
