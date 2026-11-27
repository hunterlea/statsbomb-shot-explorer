import { FreezeFrame } from './FreezeFrame'
import type { FieldKey } from '../filters'
import type { Shot } from '../types'

/**
 * The inspect panel.
 *
 * It floats over the pitch rather than pushing the pitch aside: the drawing
 * keeps the whole screen, and the panel only exists while a shot is being
 * looked at. Clicking off the shot — on the pitch, away from any dot — or
 * pressing the minimise button shrinks it to a small handle on the right
 * edge; the handle brings the same shot back without another search.
 *
 * One stacked column, no tabs: header, freeze frame, then the plain facts.
 *
 * Every value in here is a control. Clicking one filters on that value's own
 * field and runs the query immediately, which is why the same three lines of
 * copy are not repeated after each block — there is one line, at the foot.
 */

type Props = {
  /** The shot picked on the pitch. Nothing is rendered until there is one. */
  shot: Shot | null
  /** False when the panel is minimised to its handle. */
  open: boolean
  /** Add a filter from a clicked value and run it straight away. */
  onFilter: (field: FieldKey, value: string | number | boolean) => void
  /** Bring the minimised panel back. */
  onExpand: () => void
  /** Minimise, keeping the shot so the handle can restore it. */
  onClose: () => void
}

export function ShotPanel({ shot, open, onFilter, onExpand, onClose }: Props) {
  if (!shot) return null

  // Minimised: one square-cornered handle at the pitch's right edge, naming
  // the shot it is holding.
  if (!open) {
    return (
      <button
        type="button"
        onClick={onExpand}
        className="panel absolute top-3 right-3 z-10 flex items-center gap-2 px-3 py-2 font-mono text-[12px] transition-colors hover:bg-ink/6"
        title="Show the inspect panel"
      >
        <span aria-hidden>‹</span>
        Inspect
      </button>
    )
  }

  return (
    <section className="panel absolute inset-y-3 right-3 z-10 flex w-[28rem] max-w-[calc(100vw-1.5rem)] flex-col overflow-y-auto">
      <header className="flex items-start justify-between gap-3 border-b border-ink/12 px-4 py-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => onFilter('player', shot.player_name)}
            title={`Filter by ${shot.player_name}`}
            className="-mx-1 block max-w-full truncate rounded-[2px] px-1 text-left text-[15px] font-semibold transition-colors hover:bg-ink/8"
          >
            {shot.player_name}
          </button>
          <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-ink-soft">
            <button
              type="button"
              onClick={() => onFilter('team', shot.team)}
              title={`Filter by ${shot.team}`}
              className="truncate rounded-[2px] transition-colors hover:bg-ink/8 hover:text-ink"
            >
              {shot.team}
            </button>
            <span aria-hidden>·</span>
            <button
              type="button"
              onClick={() => onFilter('minute', shot.minute)}
              title={`Filter from minute ${shot.minute}`}
              className="rounded-[2px] transition-colors hover:bg-ink/8 hover:text-ink"
            >
              {shot.minute}&apos;
            </button>
          </p>
        </div>

        <div className="flex shrink-0 items-start gap-2">
          <div className="text-right">
            <button
              type="button"
              onClick={() => onFilter('outcome', shot.outcome)}
              title={`Filter by ${shot.outcome}`}
              className={`rounded-[2px] px-1.5 py-0.5 font-mono text-[12px] font-semibold transition-colors ${
                shot.goal
                  ? 'bg-accent text-ink'
                  : 'text-ink hover:bg-ink/8'
              }`}
            >
              {shot.outcome}
            </button>
            <div className="mt-1">
              <button
                type="button"
                onClick={() => onFilter('xG', shot.statsbomb_xg ?? 0)}
                title="Filter by xG"
                className="-mr-1 rounded-[2px] px-1 py-0.5 font-mono text-[15px] font-medium transition-colors hover:bg-ink/8"
              >
                <span className="mr-1 text-[11px] font-normal text-ink-soft">xG</span>
                {shot.statsbomb_xg?.toFixed(2) ?? 'n/a'}
              </button>
            </div>
          </div>

          {/* Minimise, not close: the shot stays picked so the handle can
              bring it back. */}
          <button
            type="button"
            onClick={onClose}
            className="mt-0.5 grid size-6 place-items-center rounded-[2px] text-ink-soft transition-colors hover:bg-ink/10 hover:text-ink"
            aria-label="Minimise the inspect panel"
            title="Minimise"
          >
            –
          </button>
        </div>
      </header>

      <div className="pb-3">
        <FreezeFrame shot={shot} />
      </div>

      {/* The plain facts: text values, no measurements, but still filters. */}
      <dl className="border-t border-ink/10 px-4 py-3 text-[13px]">
        <Fact label="Type" value={shot.shot_type} field="shotType" onFilter={onFilter} />
        <Fact label="Body part" value={shot.body_part} field="bodyPart" onFilter={onFilter} />
      </dl>

      <p className="mt-auto border-t border-ink/10 px-4 py-3 text-[11px] leading-4 text-ink-soft">
        Click any value to filter by it.
      </p>
    </section>
  )
}

/** One text fact: label left, value right, click to filter. */
function Fact({
  label,
  value,
  field,
  onFilter,
}: {
  label: string
  value: string
  field: FieldKey
  onFilter: Props['onFilter']
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-ink/10 pb-1.5 last:border-b-0 last:pb-0">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="text-right">
        <button
          type="button"
          onClick={() => onFilter(field, value)}
          title={`Filter by ${value}`}
          className="cursor-pointer truncate rounded-[2px] px-1 transition-colors hover:bg-ink/8"
        >
          {value}
        </button>
      </dd>
    </div>
  )
}
