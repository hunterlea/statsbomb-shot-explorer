/**
 * The site's icons. The standard ones come from Lucide; Icon draws our own
 * (the ball and the brand marks). Every icon is on a 24px grid and shown at
 * 12, 16 or 20px. The stroke grows as the icon shrinks, so a 12px cross looks
 * as heavy as a 20px chevron: about 1.5px on screen at every size.
 */

import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Funnel,
  ListFilter,
  Plus,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react'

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
  /** Filled and outlined. */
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

type UiIconProps = { size?: IconSize; className?: string }
type SolidIconProps = UiIconProps & { solid?: boolean }

/** A Lucide icon at the site's sizes, with the same size-matched stroke as Icon. */
function ui(Lucide: LucideIcon) {
  return function UiIcon({ size = 16, className = 'flex-none', solid }: SolidIconProps) {
    return (
      <Lucide
        size={size}
        strokeWidth={36 / size}
        fill={solid ? 'currentColor' : 'none'}
        aria-hidden="true"
        className={className}
      />
    )
  }
}

export const CrossIcon = ui(X)
export const PlusIcon = ui(Plus)
export const CheckIcon = ui(Check)
export const SearchIcon = ui(Search)
export const ChevronLeftIcon = ui(ChevronLeft)
export const ChevronRightIcon = ui(ChevronRight)
export const ChevronDownIcon = ui(ChevronDown)
/** The filter funnel. `solid` fills it, for a filter that is switched on. */
export const FunnelIcon = ui(Funnel)
/** Three shortening lines: the button that opens the filters. */
export const FiltersIcon = ui(ListFilter)
export const ExternalLinkIcon = ui(ExternalLink)

export type { UiIconProps }
