import { useEffect, useRef, useState } from 'react'
import { whereWithout, type Filter } from '@/models/filters'
import { SUGGESTION_FIELD } from './constants'
import { searchSuggestions, type Suggestion } from '@/data/queries'
import { CrossIcon, SearchIcon } from '@/components/icons/icons'
import { formatCount, prettyName } from '@/utils/format'

/**
 * Finds teams, players and competitions; picking one adds an exact-match pill.
 * Like the checklists, it only offers what the other filters leave.
 */
export function SearchBox({
  filters,
  inputRef,
  onPick,
  onFocus,
}: {
  filters: Filter[]
  inputRef: React.RefObject<HTMLInputElement | null>
  onPick: (s: Suggestion) => void
  onFocus: () => void
}) {
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [found, setFound] = useState<Suggestion[]>([])
  const [active, setActive] = useState(-1)

  const where = {
    Player: whereWithout(filters, SUGGESTION_FIELD.Player),
    Team: whereWithout(filters, SUGGESTION_FIELD.Team),
    Competition: whereWithout(filters, SUGGESTION_FIELD.Competition),
  }
  const whereKey = JSON.stringify(where)

  useEffect(() => {
    const q = value.trim()
    if (!q) {
      setFound([])
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      searchSuggestions(q, 8, JSON.parse(whereKey) as typeof where)
        .then((rows) => {
          if (cancelled) return
          setFound(rows)
          setActive(rows.length ? 0 : -1)
        })
        .catch((err: unknown) => console.error('suggestions failed', err))
    }, 120)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [value, whereKey])

  const boxRef = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ top: number; left: number } | null>(null)
  const shown = open && found.length > 0
  // Keep the list under the box while the panel or page scrolls.
  useEffect(() => {
    if (!shown) return
    const place = () => {
      const r = boxRef.current?.getBoundingClientRect()
      if (!r) return
      setAt({ top: r.bottom + 6, left: Math.min(r.left, window.innerWidth - Math.min(340, window.innerWidth - 32) - 16) })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [shown])
  const choose = (s: Suggestion) => {
    onPick(s)
    setValue('')
    setFound([])
    inputRef.current?.focus()
  }

  return (
    <div ref={boxRef} className="relative z-[3] w-full">
      <label className="flex h-10 min-w-0 items-center gap-2 rounded-lg border border-chalk/35 bg-chalk/10 px-3 text-chalk focus-within:border-2 focus-within:border-yellow focus-within:px-[11px]">
        <SearchIcon />
        <span className="sr-only">Search for a team, player or competition</span>
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={shown}
          aria-controls="search-suggestions"
          aria-autocomplete="list"
          aria-activedescendant={shown && active >= 0 ? `suggestion-${active}` : undefined}
          autoComplete="off"
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setOpen(true)
          }}
          onFocus={() => {
            setOpen(true)
            onFocus()
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && value) {
              // Clear the box first; a second Escape closes the sheet.
              e.preventDefault()
              setValue('')
              return
            }
            if (!shown) return
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((i) => (i + 1) % found.length)
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((i) => (i <= 0 ? found.length - 1 : i - 1))
            } else if (e.key === 'Enter' && active >= 0) {
              e.preventDefault()
              choose(found[active]!)
            }
          }}
          placeholder="Team, player or competition"
          className="on-grass min-w-0 flex-1 border-0 bg-transparent text-[14px] text-chalk outline-none"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              setValue('')
              inputRef.current?.focus()
            }}
            aria-label="Clear the search"
            className="-mr-1.5 grid size-7 shrink-0 place-items-center rounded-md text-chalk hover:bg-chalk/15"
          >
            <CrossIcon />
          </button>
        )}
      </label>

      {shown && (
        <ul
          id="search-suggestions"
          role="listbox"
          aria-label="Suggestions"
          // Fixed to the screen, not the panel, so the panel's scrolling edge
          // never cuts it off.
          style={at ? { top: at.top, left: at.left } : undefined}
          className="fixed z-[80] m-0 w-[min(340px,calc(100vw-32px))] list-none overflow-hidden rounded-xl border border-line bg-card p-1.5 text-ink shadow-popover"
        >
          {found.map((s, i) => (
            <li
              key={`${s.kind}:${s.value}`}
              id={`suggestion-${i}`}
              role="option"
              aria-selected={i === active}
              // Keep focus in the box so the click lands before the list closes.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(s)}
              onMouseEnter={() => setActive(i)}
              className={`flex min-h-[38px] cursor-pointer items-center gap-2.5 rounded-md px-2 text-[14px] ${
                i === active ? 'bg-yellow-soft' : ''
              }`}
            >
              <span className="min-w-0 flex-1 truncate">
                <Highlight text={s.kind === 'Competition' ? prettyName(s.value) : s.value} match={value.trim()} />
              </span>
              <span className="shrink-0 text-[12px] text-muted">
                {s.kind} · <span className="num">{formatCount(s.shots)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** The text with the typed part in bold. */
export function Highlight({ text, match }: { text: string; match: string }) {
  const at = match ? text.toLowerCase().indexOf(match.toLowerCase()) : -1
  if (at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <strong>{text.slice(at, at + match.length)}</strong>
      {text.slice(at + match.length)}
    </>
  )
}
