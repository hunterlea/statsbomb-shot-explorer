/**
 * The site's icons. Every icon is drawn on a 24px grid and shown at 12, 16 or
 * 20px. The stroke grows as the icon shrinks, so a 12px cross looks as heavy
 * as a 20px chevron: about 1.5px on screen at every size.
 */

export type IconSize = 12 | 16 | 20

export function Icon({
  size = 16,
  fill,
  solid,
  className = 'flex-none',
  children,
}: {
  size?: IconSize
  fill?: boolean
  /** Filled and outlined: a funnel that is switched on. */
  solid?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill || solid ? 'currentColor' : 'none'}
      stroke={fill ? 'none' : 'currentColor'}
      strokeWidth={36 / size}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  )
}

export function CrossIcon({ size = 16 }: { size?: IconSize }) {
  return (
    <Icon size={size}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Icon>
  )
}

export function PlusIcon({ size = 16 }: { size?: IconSize }) {
  return (
    <Icon size={size}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  )
}

export function CheckIcon({ size = 16 }: { size?: IconSize }) {
  return (
    <Icon size={size}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Icon>
  )
}

export function SearchIcon({ size = 16 }: { size?: IconSize }) {
  return (
    <Icon size={size}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </Icon>
  )
}
