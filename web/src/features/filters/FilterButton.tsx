import { Icon } from '@/components/icons/icons'

/** The icon button that opens the filters on a phone, with a count. */
export function FilterButton({
  count,
  expanded,
  onClick,
  buttonRef,
  className = '',
}: {
  count: number
  expanded: boolean
  onClick: () => void
  buttonRef?: React.Ref<HTMLButtonElement>
  className?: string
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-haspopup="dialog"
      aria-label={count ? `Filters, ${count} applied` : 'Filters'}
      title="Filters"
      className={`grass-btn relative size-11 flex-none justify-center rounded-control border-2 bg-grass-deep/35 p-0 sm:size-14 sm:rounded-xl ${
        count ? 'border-yellow' : 'border-chalk/55'
      } ${className}`}
    >
      <Icon size={20}>
        <path d="M4 6h16M7 12h10M10 18h4" />
      </Icon>
      {count > 0 && (
        <span
          aria-hidden="true"
          className="badge absolute -top-2 -right-2 shadow-[0_0_0_2px_var(--color-grass)]"
        >
          {count}
        </span>
      )}
    </button>
  )
}
