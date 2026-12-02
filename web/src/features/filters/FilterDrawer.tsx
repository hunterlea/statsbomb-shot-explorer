import { useEffect, useRef } from 'react'
import { pillCount } from '@/domain/filters'
import { Drawer, DrawerFooter, DrawerHeader } from '@/components/ui/Drawer'
import { FilterPanel, type PanelProps } from './FilterPanel'
import { formatCount } from '@/utils/format'

/** The panel as a drawer from the left, for phones. */
export function FilterDrawer({
  open,
  onClose,
  shotCount,
  ...props
}: PanelProps & { open: boolean; onClose: () => void; shotCount: number }) {
  const { filters, onChange } = props
  const searchRef = useRef<HTMLInputElement>(null)
  const applied = pillCount(filters)
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => searchRef.current?.focus(), 30)
    return () => window.clearTimeout(t)
  }, [open])
  return (
    <Drawer open={open} onClose={onClose} label="Close filters" titleId="filters-title" width="min(380px,100vw)">
      <DrawerHeader
        id="filters-title"
        title="Filters"
        badge={applied > 0 ? `${applied} applied` : undefined}
        closeLabel="Close filters"
        onClose={onClose}
      />
      <FilterPanel {...props} searchRef={searchRef} />
      <DrawerFooter>
        <button
          type="button"
          disabled={filters.length === 0}
          onClick={() => onChange([])}
          className="link-btn text-chalk"
        >
          Clear all
        </button>
        <button type="button" onClick={onClose} className="btn-primary flex-1">
          Show {formatCount(shotCount)} {shotCount === 1 ? 'shot' : 'shots'}
        </button>
      </DrawerFooter>
    </Drawer>
  )
}
