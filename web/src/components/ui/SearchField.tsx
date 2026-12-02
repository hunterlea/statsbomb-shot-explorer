import type { Ref } from 'react'
import { SearchIcon } from '@/components/icons/icons'

const TONES = {
  /** On the green panel. */
  grass: {
    box: 'h-10 border-chalk/35 bg-chalk/10 px-3 focus-within:border-2 focus-within:border-yellow focus-within:px-[11px]',
    input: 'on-grass text-chalk',
  },
  /** On a chalk card. */
  chalk: {
    box: 'h-9 border-line-strong px-2.5 focus-within:border-2 focus-within:border-grass focus-within:px-[9px]',
    input: '',
  },
}

/** A search box that clears on Escape before anything else closes. */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  tone,
  inputRef,
  autoFocus,
  stopEscape,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  /** Read out by screen readers; the box has no visible label. */
  label: string
  tone: keyof typeof TONES
  inputRef?: Ref<HTMLInputElement>
  autoFocus?: boolean
  /** Keep Escape from also reaching a parent that listens for it. */
  stopEscape?: boolean
}) {
  const t = TONES[tone]
  return (
    <label className={`flex items-center gap-2 rounded-lg border ${t.box}`}>
      <SearchIcon />
      <span className="sr-only">{label}</span>
      <input
        ref={inputRef}
        type="search"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.preventDefault()
            if (stopEscape) e.stopPropagation()
            onChange('')
          }
        }}
        placeholder={placeholder}
        className={`min-w-0 flex-1 border-0 bg-transparent text-[14px] outline-none ${t.input}`}
      />
    </label>
  )
}
