import type { Shot } from '@/data/schemas'
import { speedKmh } from '@/features/shot-sheet/pitch-view/ballFlight'
import { formatField } from '@/utils/format'
import { YARD, metres } from '@/utils/units'

/** The shot's own StatsBomb fields, as recorded. */
export function ShotData({ row, shot }: { row: Record<string, unknown>; shot: Shot }) {
  const fields: [string, unknown, string?][] = [
    ['Outcome', shot.outcome],
    ['Minute', shot.minute],
    ['Shot type', shot.shot_type],
    ['Body part', shot.body_part],
    ['Technique', row.technique],
    ['Play pattern', shot.play_pattern],
    ['Under pressure', row.under_pressure],
    ['Counterpress', row.counterpress, 'Shot came from winning the ball back straight after losing it'],
    ['Distance to goal (m)', metres(row.DistToGoal)],
    ['Distance to keeper (m)', metres(row.DistToKeeper)],
    ['Height where it ended (m)', shot.end_z != null ? shot.end_z * YARD : null],
    ['Ball speed (km/h)', speedKmh(shot.ball_speed)],
    ['Goalkeeper', shot.goalkeeper_name],
  ]
  return (
    <dl
      aria-label="Shot data"
      className="m-0 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-6 gap-y-0 overflow-hidden rounded-xl border border-line bg-card p-1"
    >
      {fields.map(([label, value, hint]) => (
        <div key={label} className="flex items-baseline justify-between gap-3 border-b border-rule px-3 py-2.5 last:border-b-0">
          <dt className="text-[13px] text-muted" title={hint}>
            {label}
          </dt>
          <dd className="m-0 text-right text-[14px] font-semibold">{formatField(value)}</dd>
        </div>
      ))}
    </dl>
  )
}
