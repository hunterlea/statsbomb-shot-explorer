import { useEffect, useRef } from 'react'
import { pillCount } from '../../filters'
import { CloseButton, Drawer } from './Drawer'
import { FilterPanel, type PanelProps } from './FilterPanel'
import { formatCount } from '../../utils/format'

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
      <div className="flex min-h-[52px] flex-none items-center gap-2 py-1.5 pr-1.5 pl-4">
        <h2 id="filters-title" className="m-0 font-display text-[24px] font-bold">
          Filters
        </h2>
        {applied > 0 && <span className="badge px-2">{applied} applied</span>}
        <CloseButton label="Close filters" onClick={onClose} />
      </div>
      <FilterPanel {...props} searchRef={searchRef} />
      <div className="flex flex-none items-center gap-3 border-t border-chalk/20 bg-panel-foot px-4 pt-3 pb-4">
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
      </div>
    </Drawer>
  )
}
