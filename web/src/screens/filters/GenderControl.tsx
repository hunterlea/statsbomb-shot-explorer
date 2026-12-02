import { filterOnField, setFieldFilter, splitList, type Filter } from '@/models/filters'
import { SegmentedControl } from '@/components/ui/SegmentedControl'

const OPTIONS = [
  ['all', 'All'],
  ['male', "Men's"],
  ['female', "Women's"],
] as const

/** All, men's or women's competitions. */
export function GenderControl({ filters, onChange }: { filters: Filter[]; onChange: (next: Filter[]) => void }) {
  const f = filterOnField(filters, 'gender')
  const picked = f?.operator === 'anyOf' ? splitList(f.value) : []
  const current = picked.length === 1 ? picked[0] : 'all'
  return (
    <SegmentedControl
      label="Men's or women's"
      kind="toggle"
      tone="dark"
      options={OPTIONS}
      value={current as (typeof OPTIONS)[number][0]}
      onChange={(v) => onChange(setFieldFilter(filters, 'gender', v === 'all' ? null : { operator: 'anyOf', value: v }))}
    />
  )
}
