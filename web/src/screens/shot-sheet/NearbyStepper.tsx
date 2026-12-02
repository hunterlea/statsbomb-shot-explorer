import { ChevronLeftIcon, ChevronRightIcon } from '@/components/icons/icons'
import type { Nearby } from './types'
import { formatCount } from '@/utils/format'

/** Previous and next through the shots around this one. */
export function NearbyStepper({ nearby, phone }: { nearby: Nearby; phone: boolean }) {
  const total = nearby.goals.length
  const noun = nearby.all ? 'shot' : 'nearby shot'
  const button = (delta: 1 | -1, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => nearby.onStep(delta)}
      aria-label={label}
      className="icon-btn border border-ink/25 bg-card/70"
    >
      {icon}
    </button>
  )
  return (
    <div role="group" aria-label={nearby.all ? 'All shots' : 'Nearby shots'} className="flex items-center gap-2.5 rounded-xl bg-card/45 px-2.5 py-2">
      {button(-1, `Previous ${noun}`, <ChevronLeftIcon size={20} />)}
      <div className={`flex min-w-0 flex-1 flex-col gap-1 ${phone ? 'items-center' : 'items-start'}`}>
        <span aria-live="polite" className="text-[14px] font-semibold">
          {nearby.all ? 'Shot' : 'Nearby shot'} {nearby.index + 1} of {formatCount(total)}
        </span>
        {!phone && total <= 24 && (
          <span aria-hidden="true" className="flex items-center gap-1">
            {nearby.goals.map((g, i) => (
              <span
                key={i}
                className="h-2 rounded-full"
                style={{
                  width: i === nearby.index ? 18 : 8,
                  background: i === nearby.index ? 'var(--color-ink)' : g ? 'var(--color-yellow-deep)' : 'rgba(18,58,36,0.25)',
                }}
              />
            ))}
          </span>
        )}
      </div>
      {button(1, `Next ${noun}`, <ChevronRightIcon size={20} />)}
    </div>
  )
}
