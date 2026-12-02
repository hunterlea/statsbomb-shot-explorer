import { filterOnField, setFieldFilter, splitList, type Filter } from '@/domain/filters'
import { segment, segmentGroup } from './constants'

/** All, men's or women's competitions. */
export function GenderControl({ filters, onChange }: { filters: Filter[]; onChange: (next: Filter[]) => void }) {
  const f = filterOnField(filters, 'gender')
  const picked = f?.operator === 'anyOf' ? splitList(f.value) : []
  const current = picked.length === 1 ? picked[0] : 'all'
  return (
    <div role="group" aria-label="Men's or women's" className={segmentGroup}>
      {(
        [
          ['all', 'All'],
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
