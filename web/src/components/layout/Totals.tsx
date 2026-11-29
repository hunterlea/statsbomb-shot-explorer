import { totals } from '../../queries'
import { formatXg, XG_DIGITS } from '../../units'

export type TotalCounts = Awaited<ReturnType<typeof totals>>

/** The scoreboard: shots, goals, conversion and average xG for the filters. */
export function Totals({ summary, overall, filtered }: { summary: TotalCounts; overall: TotalCounts; filtered: boolean }) {
  const ofLine = (n: number) => (filtered ? `of ${n.toLocaleString()}` : 'All shots')
  const convDiff = summary.conversion - overall.conversion
  const xgDiff = summary.meanXg != null && overall.meanXg != null ? summary.meanXg - overall.meanXg : null
  const signed = (v: number, digits: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}`

  return (
    <dl
      aria-label="Totals for the current filters"
      className="num m-0 grid min-w-0 flex-1 grid-cols-4 items-stretch rounded-xl border-2 border-chalk/55 bg-grass-deep/35 sm:flex sm:flex-none"
    >
      <Stat label="Shots" value={summary.shots.toLocaleString()} sub={ofLine(overall.shots)} />
      <Stat label="Goals" value={summary.goals.toLocaleString()} sub={ofLine(overall.goals)} yellow />
      <div className="flex min-w-0 flex-col justify-center border-r-2 border-chalk/25 px-2 py-1.5 sm:gap-1 sm:px-[18px] sm:py-2">
        <dt className="text-[12px] whitespace-nowrap text-chalk/85 sm:text-[14px]">Conversion</dt>
        <dd className="m-0 flex items-center gap-2">
          <span className="font-display text-[20px] leading-[1.05] font-bold sm:text-[30px]">{summary.conversion.toFixed(1)}%</span>
          <span aria-hidden="true" className="relative hidden h-2 w-14 overflow-hidden rounded-full bg-chalk/25 sm:block">
            <span className="absolute inset-y-0 left-0 bg-yellow" style={{ width: `${Math.min(100, summary.conversion)}%` }} />
            {filtered && (
              <span
                className="absolute -inset-y-0.5 w-0.5 bg-chalk"
                style={{ left: `${Math.min(100, overall.conversion)}%` }}
              />
            )}
          </span>
        </dd>
        <span className={`text-[12px] whitespace-nowrap sm:text-[14px] ${filtered ? 'font-semibold text-yellow' : 'text-chalk/85'}`}>
          {filtered ? (
            <>
              {signed(convDiff, 1)} <abbr title="percentage points" className="no-underline">pp</abbr><span className="hidden sm:inline"> vs all shots</span>
            </>
          ) : (
            'All shots'
          )}
        </span>
      </div>
      <Stat
        label={
          <span className="inline-flex items-center gap-1.5">
            <span>
              <span className="sm:hidden">Avg</span><span className="hidden sm:inline">Average StatsBomb</span> xG
            </span>
            <XgHelp />
          </span>
        }
        value={formatXg(summary.meanXg)}
        sub={
          filtered && xgDiff != null ? (
            <>
              {signed(xgDiff, XG_DIGITS)}
              <span className="hidden sm:inline"> vs all shots</span>
            </>
          ) : (
            'All shots'
          )
        }
        highlightSub={filtered && xgDiff != null}
        last
      />
    </dl>
  )
}

export function Stat({
  label,
  value,
  sub,
  yellow,
  highlightSub,
  last,
}: {
  label: React.ReactNode
  value: string
  sub: React.ReactNode
  yellow?: boolean
  highlightSub?: boolean
  last?: boolean
}) {
  return (
    <div
      className={`flex min-w-0 flex-col justify-center px-2 py-1.5 sm:px-[18px] sm:py-2 ${last ? '' : 'border-r-2 border-chalk/25'} ${
        yellow ? 'bg-yellow' : ''
      }`}
    >
      <dt className={`text-[12px] whitespace-nowrap sm:text-[14px] ${yellow ? 'text-yellow-ink' : 'text-chalk/85'}`}>{label}</dt>
      <dd className={`m-0 font-display text-[20px] leading-[1.05] font-bold sm:text-[30px] ${yellow ? 'text-ink' : ''}`}>{value}</dd>
      <span
        className={`truncate text-[12px] sm:text-[14px] ${yellow ? 'text-yellow-ink' : highlightSub ? 'font-semibold text-yellow' : 'text-chalk/85'}`}
      >
        {sub}
      </span>
    </div>
  )
}

/** A "?" beside Average xG that says what xG is, on hover, focus or tap. */
function XgHelp() {
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-label="What is xG?"
        aria-describedby="xg-help"
        className="grid size-[18px] place-items-center rounded-full border-[1.5px] border-chalk/70 font-display text-[12px] leading-none font-bold text-chalk hover:bg-chalk/15 focus-visible:outline-3 focus-visible:outline-yellow"
      >
        ?
      </button>
      <span
        id="xg-help"
        role="tooltip"
        className="pointer-events-none invisible absolute top-[calc(100%+8px)] right-0 z-30 w-[min(260px,80vw)] rounded-lg bg-card px-3 py-2.5 text-left font-sans text-[13px] leading-snug font-normal whitespace-normal text-ink opacity-0 shadow-popover transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
      >
        xG (expected goals) is the chance a shot becomes a goal, from 0 to 1. Average xG is StatsBomb's xG averaged
        over the shots shown.
      </span>
    </span>
  )
}
