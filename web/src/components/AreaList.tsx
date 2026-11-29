import { useEffect, useRef, useState } from 'react'
import { shotSummaries, type PlotShot, type ShotSummary } from '../queries'

type Props = {
  shots: PlotShot[]
  /** Where the square is, in % of the pitch, so the list can sit beside it. */
  at: { left: number; top: number }
  /** Phones get a sheet from the bottom instead of a popover. */
  phone: boolean
  onPick: (index: number) => void
  onClose: () => void
  /** The shot under the pointer or in focus, to point out on the pitch. */
  onHover?: (shotId: string | null) => void
}

/**
 * Every shot in the square that was clicked, nearest first. Picking one
 * analyses it; the sheet can then step through the rest.
 */
export function AreaList({ shots, at, phone, onPick, onClose, onHover }: Props) {
  // Stop pointing at a shot once the list goes.
  useEffect(() => () => onHover?.(null), [onHover])

  const [rows, setRows] = useState<ShotSummary[] | null>(null)
  const firstRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let cancelled = false
    setRows(null)
    shotSummaries(shots.map((s) => s.shot_id))
      .then((r) => {
        if (!cancelled) setRows(r)
      })
      .catch((err: unknown) => {
        console.error('area query failed', err)
        if (!cancelled) setRows([])
      })
    return () => {
      cancelled = true
    }
  }, [shots])

  useEffect(() => {
    if (rows?.length) firstRef.current?.focus({ preventScroll: true })
  }, [rows])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const goals = shots.filter((s) => s.goal).length
  const xgs = (rows ?? []).map((r) => r.statsbomb_xg).filter((v): v is number => v != null)
  const meanXg = xgs.length ? xgs.reduce((a, b) => a + b, 0) / xgs.length : null

  const body = (
    <>
      <div className="flex items-center gap-2 pt-2.5 pr-1.5 pb-1.5 pl-3.5">
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 id="area-title" className="m-0 font-display text-[22px] leading-[1.1] font-bold">
            {shots.length.toLocaleString()} shots here
          </h2>
          <span className="text-[13px] text-muted">
            {goals} {goals === 1 ? 'goal' : 'goals'}
            {meanXg != null && ` · mean xG ${meanXg.toFixed(2)}`}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the list"
          className="chalk-btn grid size-11 flex-none place-items-center rounded-[10px]"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <ul
        onMouseLeave={() => onHover?.(null)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onHover?.(null)
        }}
        className={`m-0 flex list-none flex-col overflow-y-auto px-1.5 pb-1.5 ${phone ? 'max-h-[45dvh]' : 'max-h-[300px]'}`}>
        {rows === null && <li className="px-2 py-3 text-[14px] text-muted">Loading...</li>}
        {rows?.map((r, i) => (
          <li key={r.shot_id}>
            <button
              ref={i === 0 ? firstRef : undefined}
              type="button"
              onClick={() => onPick(i)}
              onMouseEnter={() => onHover?.(r.shot_id)}
              onFocus={() => onHover?.(r.shot_id)}
              className="chalk-btn flex min-h-[52px] w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-ink"
            >
              <span
                aria-hidden="true"
                className={`box-border size-3 flex-none rounded-full border-2 ${
                  r.goal ? 'border-ink bg-yellow' : 'border-transparent bg-ink/35'
                }`}
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-semibold">{r.player_name}</span>
                <span className="truncate text-[13px] text-muted">
                  {r.team} · {r.minute}' · {r.outcome}
                </span>
              </span>
              <span className="num flex-none text-[15px] font-bold">
                {r.statsbomb_xg != null ? r.statsbomb_xg.toFixed(2) : '—'}
              </span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-muted">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      <div className="border-t border-line px-3.5 pt-2 pb-3.5">
        <button
          type="button"
          onClick={() => onPick(0)}
          className="h-11 w-full rounded-[10px] bg-grass text-[15px] font-bold text-chalk"
        >
          Analyse all {shots.length.toLocaleString()}, one by one
        </button>
      </div>
    </>
  )

  if (phone) {
    return (
      <div className="fixed inset-0 z-[45]">
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close the list"
          onClick={onClose}
          className="absolute inset-0 border-0 bg-grass-deep/45 p-0"
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="area-title"
          className="absolute inset-x-0 bottom-0 flex flex-col rounded-t-2xl bg-white text-ink shadow-[0_-12px_32px_rgba(6,20,11,0.35)]"
        >
          <span aria-hidden="true" className="mx-auto mt-2 h-1 w-10 rounded-full bg-[#c9d6cc]" />
          {body}
        </div>
      </div>
    )
  }

  // Beside the square: to its right on the left of the pitch, else its left.
  const right = at.left < 55
  return (
    <div
      role="dialog"
      aria-labelledby="area-title"
      className="absolute z-[4] flex w-[360px] flex-col overflow-hidden rounded-xl bg-white text-ink shadow-[0_16px_40px_rgba(6,20,11,0.4)]"
      style={{
        top: `clamp(0px, calc(${at.top}% - 60px), calc(100% - 440px))`,
        ...(right ? { left: `calc(${at.left}% + 40px)` } : { right: `calc(${100 - at.left}% + 40px)` }),
      }}
    >
      {body}
    </div>
  )
}
