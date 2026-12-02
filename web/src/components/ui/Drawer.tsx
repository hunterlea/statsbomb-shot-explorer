import { useEffect, useRef } from 'react'
import { CrossIcon } from '@/components/icons/icons'

/** A sheet from the left over a dimmed page, with Escape and a focus trap. */
export function Drawer({
  open,
  onClose,
  label,
  titleId,
  width,
  z = 60,
  children,
}: {
  open: boolean
  onClose: () => void
  label: string
  titleId: string
  width: string
  z?: number
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !ref.current) return
    const focusable = [
      ...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select, [tabindex]:not([tabindex="-1"])'),
    ].filter((el) => el.offsetParent !== null)
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (!first || !last) return
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div
      aria-hidden={!open}
      className="fixed inset-0"
      style={{
        zIndex: z,
        visibility: open ? 'visible' : 'hidden',
        pointerEvents: open ? 'auto' : 'none',
        transition: `visibility 0s linear ${open ? '0s' : '.25s'}`,
      }}
    >
      <button
        type="button"
        tabIndex={-1}
        onClick={onClose}
        aria-label={label}
        className="slide absolute inset-0 border-0 bg-grass-deep/55 p-0"
        style={{ opacity: open ? 1 : 0 }}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="slide absolute inset-y-0 left-0 flex flex-col border-r-[3px] border-yellow bg-panel text-chalk shadow-sheet-left"
        style={{ width, transform: open ? 'none' : 'translateX(-105%)' }}
      >
        {children}
      </div>
    </div>
  )
}

export function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="icon-btn on-grass ml-auto">
      <CrossIcon size={20} />
    </button>
  )
}

/** The drawer's top bar: a title, an optional count badge and the close button. */
export function DrawerHeader({
  id,
  title,
  badge,
  closeLabel,
  onClose,
}: {
  id: string
  title: string
  badge?: string
  closeLabel: string
  onClose: () => void
}) {
  return (
    <div className="flex min-h-[52px] flex-none items-center gap-2 py-1.5 pr-1.5 pl-4">
      <h2 id={id} className="m-0 font-display text-[24px] font-bold">
        {title}
      </h2>
      {badge && <span className="badge px-2">{badge}</span>}
      <CloseButton label={closeLabel} onClick={onClose} />
    </div>
  )
}

/** The drawer's bottom bar, for its main action. */
export function DrawerFooter({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-none items-center gap-3 border-t border-chalk/20 bg-panel-foot px-4 pt-3 pb-4">{children}</div>
}
