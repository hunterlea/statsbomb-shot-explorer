/**
 * The first screen, while the shots load: the site's header, a pitch with a
 * ball rolling towards goal, and each step in plain words.
 */

import { CheckIcon } from './icons'

export type Stage = 'engine' | 'data' | 'filters'

const STEPS: { stage: Stage; label: string }[] = [
  { stage: 'engine', label: 'Starting up' },
  { stage: 'data', label: 'Loading every shot' },
  { stage: 'filters', label: 'Lining up the filters' },
]

export function Loading({ stage }: { stage: Stage }) {
  const at = STEPS.findIndex((s) => s.stage === stage)
  const pct = Math.round(((at + 0.5) / STEPS.length) * 100)

  return (
    <div className="flex min-h-dvh flex-col">
      <Masthead />
      <main className="grid flex-1 place-items-center px-6 py-10">
        <div role="status" aria-live="polite" className="flex w-full max-w-[380px] flex-col items-center gap-6 text-center">
          <svg viewBox="-2 -4 84 50" className="w-[240px]" aria-hidden="true">
            <g fill="none" stroke="var(--color-chalk)" strokeWidth="1.4" strokeLinejoin="round" opacity="0.9">
              <path d="M0 46 L0 0 L80 0 L80 46" />
              <rect x="18" y="0" width="44" height="18" />
              <rect x="30" y="0" width="20" height="6" />
              <path d="M32 18 A10 10 0 0 0 48 18" />
              <rect x="36" y="-2.4" width="8" height="2.4" strokeWidth="1.8" />
            </g>
            <g className="loading-ball">
              <circle r="2.4" fill="var(--color-yellow)" stroke="var(--color-grass-deep)" strokeWidth="0.7" />
            </g>
          </svg>

          <div className="flex flex-col gap-1.5">
            <h1 className="m-0 font-display text-[30px] leading-tight font-bold">Setting up the shot map</h1>
            <p className="m-0 text-[15px] text-chalk/85">Over 100,000 shots from StatsBomb's open data</p>
          </div>

          <div className="flex w-full flex-col gap-3">
            <div className="h-2 w-full overflow-hidden rounded-full bg-chalk/20">
              <div className="h-full rounded-full bg-yellow transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
            </div>
            <ol className="m-0 flex list-none flex-col gap-1.5 p-0 text-left text-[15px]">
              {STEPS.map((s, i) => {
                const done = i < at
                const now = i === at
                return (
                  <li key={s.stage} className={`flex items-center gap-2.5 ${done ? 'text-chalk/85' : now ? 'font-semibold text-chalk' : 'text-chalk/55'}`}>
                    <span
                      aria-hidden="true"
                      className={`grid size-5 flex-none place-items-center rounded-full ${
                        done ? 'bg-yellow text-ink' : now ? 'border-2 border-yellow' : 'border-2 border-chalk/40'
                      }`}
                    >
                      {done && (
                        <CheckIcon size={12} />
                      )}
                      {now && <span className="loading-dot size-2 rounded-full bg-yellow" />}
                    </span>
                    {s.label}
                    <span className="sr-only">{done ? ', done' : now ? ', in progress' : ''}</span>
                  </li>
                )
              })}
            </ol>
            <p className="m-0 text-[13px] text-chalk/75">The first visit takes longer. Later visits are quicker.</p>
          </div>
        </div>
      </main>
    </div>
  )
}

/**
 * Where visitors can report a problem. The error screens ask people to email
 * it the details. Set to null to hide the line.
 */
const CONTACT_EMAIL: string | null = 'leannejanuary@gmail.com'

/** Shown if loading fails, with the details folded away. */
export function LoadError({ message }: { message: string }) {
  return <ErrorScreen title="The shots didn't load" details={message} />
}

/** A full-page error: what happened, a reload button, and the details folded away. */
export function ErrorScreen({ title, details }: { title: string; details: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Masthead />
      <main className="grid flex-1 place-items-center px-6 py-10">
        <div role="alert" className="flex w-full max-w-[520px] flex-col gap-3">
          <h1 className="m-0 font-display text-[30px] font-bold">{title}</h1>
          <p className="m-0 text-[15px] text-chalk/90">
            {CONTACT_EMAIL ? (
              <>
                Try reloading the page. If it keeps happening, email us at{' '}
                <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-chalk underline">
                  {CONTACT_EMAIL}
                </a>{' '}
                with the details below.
              </>
            ) : (
              'Try reloading the page. If it keeps happening, the details below say what went wrong.'
            )}
          </p>
          <button type="button" onClick={() => window.location.reload()} className="btn-primary self-start">
            Reload page
          </button>
          <details className="text-[13px] text-chalk/85">
            <summary className="cursor-pointer">Details</summary>
            <pre className="mt-2 overflow-auto rounded-lg bg-grass-deep p-4 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-chalk">
              {details}
            </pre>
          </details>
        </div>
      </main>
    </div>
  )
}

/** The site's header, so the page looks the same before and after. */
export function Masthead() {
  return (
    <header className="sticky top-0 z-20 border-b-[3px] border-yellow bg-chalk text-ink">
      <div className="mx-auto flex max-w-[1600px] items-center gap-2.5 px-[clamp(16px,3vw,40px)] py-2.5">
        <Logo size={30} />
        <span className="font-display text-[24px] font-bold tracking-[0.01em]">xG Shot Explorer</span>
      </div>
    </header>
  )
}

/** The site's mark: a shot travelling towards goal. public/favicon.svg is the same drawing. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="flex-none">
      <rect width="64" height="64" rx="15" fill="#1d6b3c" />
      <rect x="13" y="12" width="38" height="17" fill="#f6f8f1" opacity=".18" />
      <path d="M25 47.5L38.5 24" stroke="#ffd23f" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0.1 5.2" fill="none" />
      <path d="M13 29V12h38v17" stroke="#f6f8f1" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="24" cy="48" r="8" fill="#ffd23f" stroke="#123a24" strokeWidth="2.2" />
    </svg>
  )
}
