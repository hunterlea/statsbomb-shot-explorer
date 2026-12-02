import type { FieldKey } from '@/domain/filters'
import type { Shot } from '@/data/schemas'
import { Icon } from '@/components/icons/icons'
import { formatField } from '@/utils/format'
import { metres } from '@/utils/units'

export type Chip = { label: string; field: FieldKey; value: string; shown: string }

/**
 * The shot's details as a table, under the pitch. The first rows filter the
 * map by this shot's value; the rest are StatsBomb's other fields.
 */
export function ShotDetails({
  shot,
  row,
  chips,
  onFilter,
  isFiltered,
  oneColumn = false,
}: {
  shot: Shot
  row: Record<string, unknown>
  chips: Chip[]
  onFilter: (field: FieldKey, value: string) => void
  isFiltered: (field: FieldKey, value: string) => boolean
  /** One column, for the narrow side panel. */
  oneColumn?: boolean
}) {
  const fields: [string, unknown][] = [
    ['Shot type', shot.shot_type],
    ['Technique', row.technique],
    ['Under pressure', row.under_pressure],
    ['Distance to goal (m)', metres(row.DistToGoal)],
    ['Distance to keeper (m)', metres(row.DistToKeeper)],
    ['Goalkeeper', shot.goalkeeper_name],
  ]
  const cell = 'flex min-h-11 items-center justify-between gap-3 border-b border-rule px-3.5 py-2'
  return (
    <section aria-label="Shot details" className="overflow-hidden rounded-control border border-line bg-card">
      <div className="border-b border-line px-3.5 py-2.5 font-display text-[20px] font-bold">Shot details</div>
      <div
        className={
          oneColumn
            ? 'grid grid-cols-1 [&>*:last-child]:border-b-0'
            : 'grid grid-cols-1 sm:grid-cols-2 sm:[&>*:nth-child(odd)]:border-r sm:[&>*:nth-child(odd)]:border-r-rule'
        }
      >
        {chips.map((c) => {
          const on = isFiltered(c.field, c.value)
          return (
            <button
              key={c.label}
              type="button"
              aria-pressed={on}
              onClick={() => onFilter(c.field, c.value)}
              title={on ? `Stop filtering the map by ${c.shown}` : `Filter the map by ${c.shown}`}
              className={`${cell} text-left text-ink ${on ? 'bg-yellow-soft' : 'bg-transparent hover:bg-yellow-soft/60'}`}
            >
              <span className="text-[13px] text-muted">{c.label}</span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-[14px] font-semibold">{c.shown}</span>
                <Icon size={16} solid={on} className={`shrink-0 ${on ? 'text-ink' : 'text-muted'}`}>
                  <path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" />
                </Icon>
              </span>
            </button>
          )
        })}
        {fields.map(([label, value]) => (
          <div key={label} className={cell}>
            <span className="text-[13px] text-muted">{label}</span>
            <span className="text-right text-[14px] font-semibold">{formatField(value)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
