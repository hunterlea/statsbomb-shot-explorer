/** Styles for each tone: `light` on a chalk sheet, `dark` on the green filter panel. */
const TONES = {
  light: {
    group: 'flex gap-1 rounded-lg bg-rule p-[3px]',
    segment: (active: boolean) =>
      `h-9 rounded-md text-[14px] font-semibold ${active ? 'bg-card text-ink shadow-raised' : 'text-ink-soft'}`,
  },
  dark: {
    group: 'flex w-full gap-0.5 rounded-lg border border-chalk/35 bg-chalk/10 p-[3px]',
    // The docked panel is narrow, so "Not modelled" drops to 13px there.
    segment: (active: boolean) =>
      `h-8 min-w-0 flex-1 whitespace-nowrap rounded-md px-1.5 text-[14px] font-semibold transition-colors lg:text-[13px] ${
        active ? 'bg-yellow text-ink' : 'text-chalk hover:bg-chalk/15'
      }`,
  },
}

/**
 * A row of buttons where one is chosen, on a chalk sheet. Use `tabs` when each
 * choice shows a different page, and `toggle` when it changes a setting.
 */
export function SegmentedControl<T extends string | boolean>({
  label,
  options,
  value,
  onChange,
  kind,
  tone = 'light',
  segmentClass = '',
}: {
  label: string
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
  kind: 'tabs' | 'toggle'
  tone?: keyof typeof TONES
  /** Width or padding for each segment. */
  segmentClass?: string
}) {
  const { group, segment } = TONES[tone]
  return (
    <div role={kind === 'tabs' ? 'tablist' : 'group'} aria-label={label} className={group}>
      {options.map(([v, text]) => {
        const active = value === v
        return (
          <button
            key={String(v)}
            type="button"
            {...(kind === 'tabs' ? { role: 'tab', 'aria-selected': active } : { 'aria-pressed': active })}
            onClick={() => onChange(v)}
            className={segmentClass ? `${segmentClass} ${segment(active)}` : segment(active)}
          >
            {text}
          </button>
        )
      })}
    </div>
  )
}
