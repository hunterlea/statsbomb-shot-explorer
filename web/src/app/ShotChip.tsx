import { CrossIcon } from '@/components/icons/icons'

/**
 * On a phone, the minimised shot in the header: tap to reopen it, or the
 * cross to close it for good. Yellow for a goal, like the sheet's tab.
 */
export function ShotChip({ goal, onOpen, onClose }: { goal: boolean; onOpen: () => void; onClose: () => void }) {
  return (
    <span
      className="inline-flex h-9 items-center rounded-full border border-ink/20 text-ink"
      style={{ background: goal ? 'var(--color-yellow)' : 'var(--color-chalk-dim)' }}
    >
      <button type="button" onClick={onOpen} className="h-full rounded-l-full pr-1.5 pl-3.5 text-[14px] font-semibold whitespace-nowrap">
        Shot analysis
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close shot analysis"
        className="grid h-full w-9 place-items-center rounded-r-full"
      >
        <CrossIcon size={16} />
      </button>
    </span>
  )
}
