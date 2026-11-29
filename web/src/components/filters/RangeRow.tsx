import { useEffect, useRef, useState } from 'react'
import { fieldSpec, numberLimits, setFieldFilter, type Filter } from '../../filters'

/** The comparisons a number filter can make, as symbols, the way Grafana shows them. */
export type Op = '=' | '!=' | '<' | '<=' | '>' | '>=' | 'between' | 'notBetween'

/** Grafana's condition names; the minute says before and after instead. */
export function opMenu(words?: readonly [string, string]): { op: Op; symbol: string; label: string }[] {
  const time = !!words
  return [
    { op: 'between', symbol: '↔', label: 'Is between' },
    { op: 'notBetween', symbol: '↮', label: 'Is not between' },
    { op: '<', symbol: '<', label: time ? 'Is before' : 'Is below' },
    { op: '<=', symbol: '≤', label: time ? 'Is before or at' : 'Is at most' },
    { op: '>', symbol: '>', label: time ? 'Is after' : 'Is above' },
    { op: '>=', symbol: '≥', label: time ? 'Is after or at' : 'Is at least' },
    { op: '=', symbol: '=', label: 'Is exactly' },
    { op: '!=', symbol: '≠', label: 'Is not' },
  ]
}

/** A number filter: a comparison menu, then one box, or two for a range. */
export function RangeRow({
  filter,
  filters,
  onChange,
  range,
}: {
  filter: Filter
  filters: Filter[]
  onChange: (next: Filter[]) => void
  range?: [number, number, boolean]
}) {
  const spec = fieldSpec(filter.field)
  const menu = opMenu(spec.words)
  const op = (menu.some((m) => m.op === filter.operator) ? filter.operator : 'between') as Op
  const current = menu.find((m) => m.op === op)!
  const two = op === 'between' || op === 'notBetween'
  const a = filter.value
  const b = filter.value2 ?? ''
  const [menuAt, setMenuAt] = useState<{ top: number; left: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const set = (next: Op, lo: string, hi: string) =>
    onChange(
      setFieldFilter(filters, filter.field, next === 'between' || next === 'notBetween' ? { operator: next, value: lo, value2: hi } : { operator: next, value: lo }),
    )

  // Close the menu on a click elsewhere, Escape, or a scroll.
  useEffect(() => {
    if (!menuAt) return
    const close = (e: Event) => {
      if (e instanceof MouseEvent && (menuRef.current?.contains(e.target as Node) || btnRef.current?.contains(e.target as Node))) return
      setMenuAt(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setMenuAt(null)
      btnRef.current?.focus()
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('scroll', close, true)
    document.addEventListener('keydown', onKey, true)
    menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('scroll', close, true)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [menuAt])

  const lim = numberLimits(filter.field, range)
  const fmt = (n: number) => String(Number.isInteger(n) ? n : Number(n.toFixed(2)))
  const unit = spec.unit ? ` ${spec.unit}` : ''
  const span = lim.min != null && lim.max != null ? `${fmt(lim.min)} to ${fmt(lim.max)}${unit}` : ''
  // A number typed outside the range is pulled back into it on leaving the box.
  const clamp = (v: string) => {
    const n = Number(v)
    if (!v.trim() || !Number.isFinite(n)) return v
    const lo = lim.min ?? -Infinity
    const hi = lim.max ?? Infinity
    return n < lo ? String(lo) : n > hi ? String(hi) : v
  }
  const limits = { min: lim.min, max: lim.max, step: lim.step, title: span ? `From ${span}, in steps of ${lim.step}` : undefined }
  const box =
    'num h-7 w-[54px] min-w-0 flex-none rounded-md border border-chalk/35 bg-chalk/10 px-1.5 text-[13px] text-chalk on-grass outline-none focus:border-yellow [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={!!menuAt}
        aria-label={`Comparison: ${current.label}`}
        title={current.label}
        onClick={() => {
          if (menuAt) return setMenuAt(null)
          const r = btnRef.current?.getBoundingClientRect()
          if (r) setMenuAt({ top: r.bottom + 4, left: r.left })
        }}
        className={`grid h-7 w-8 flex-none place-items-center rounded-md border text-[15px] leading-none font-bold ${
          menuAt ? 'border-yellow bg-chalk/20' : 'border-chalk/35 bg-chalk/10 hover:bg-chalk/20'
        }`}
      >
        {current.symbol}
      </button>
      <input
        type="number"
        aria-label={two ? `From${unit}` : `${current.label}${unit}`}
        value={a}
        {...limits}
        placeholder={lim.min != null && lim.max != null ? fmt(two || op.startsWith('>') ? lim.min : lim.max) : ''}
        onChange={(e) => set(op, e.target.value, b)}
        onBlur={() => clamp(a) !== a && set(op, clamp(a), b)}
        className={box}
      />
      {two && (
        <>
          <span aria-hidden="true" className="text-[13px] text-chalk/80">–</span>
          <input
            type="number"
            aria-label={`To${unit}`}
            value={b}
            {...limits}
            placeholder={lim.max != null ? fmt(lim.max) : ''}
            onChange={(e) => set(op, a, e.target.value)}
            onBlur={() => clamp(b) !== b && set(op, a, clamp(b))}
            className={box}
          />
        </>
      )}
      {menuAt && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Compare"
          className="fixed z-[80] flex w-[190px] flex-col rounded-lg border border-line bg-card p-1 text-ink shadow-popover"
          style={{ top: menuAt.top, left: menuAt.left }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
            e.preventDefault()
            const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
            const i = items.indexOf(document.activeElement as HTMLElement)
            items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
          }}
        >
          {menu.map((m) => (
            <button
              key={m.op}
              type="button"
              role="menuitemradio"
              aria-checked={m.op === op}
              onClick={() => {
                const nowTwo = m.op === 'between' || m.op === 'notBetween'
                // A range keeps both numbers; one box keeps the first.
                set(m.op, a, nowTwo ? (two ? b : a) : '')
                setMenuAt(null)
                btnRef.current?.focus()
              }}
              className={`chalk-btn flex h-8 items-center gap-2.5 rounded-md px-2 text-left text-[14px] ${m.op === op ? 'bg-yellow-soft font-semibold' : ''}`}
            >
              <span aria-hidden="true" className="w-5 text-center text-[15px] font-bold">
                {m.symbol}
              </span>
              {m.label}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
