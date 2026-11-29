/** One segment of a switch on a chalk sheet. */
const segment = (active: boolean) =>
  `h-9 rounded-md text-[14px] font-semibold ${active ? 'bg-card text-ink shadow-raised' : 'text-ink-soft'}`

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
  segmentClass,
}: {
  label: string
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
  kind: 'tabs' | 'toggle'
  /** Width or padding for each segment. */
  segmentClass: string
}) {
  return (
    <div role={kind === 'tabs' ? 'tablist' : 'group'} aria-label={label} className="flex gap-1 rounded-lg bg-rule p-[3px]">
      {options.map(([v, text]) => {
        const active = value === v
        return (
          <button
            key={String(v)}
            type="button"
            {...(kind === 'tabs' ? { role: 'tab', 'aria-selected': active } : { 'aria-pressed': active })}
            onClick={() => onChange(v)}
            className={`${segmentClass} ${segment(active)}`}
          >
            {text}
          </button>
        )
      })}
    </div>
  )
}
