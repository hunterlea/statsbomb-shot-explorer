/**
 * The key, off the pitch so it never covers a dot, with a question mark
 * that holds the notes about what is drawn.
 */
export function PitchKey({ notes, className = '' }: { notes: string[]; className?: string }) {
  return (
    <div className={`flex items-center gap-4 text-[14px] text-chalk sm:text-[15px] ${className}`}>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden="true" className="size-3.5 rounded-full bg-yellow" />
        Goal
      </span>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden="true" className="size-3.5 rounded-full bg-chalk/60" />
        No goal
      </span>
      {notes.length > 0 && (
        <span className="group relative inline-flex">
          <button
            type="button"
            aria-label="About this map"
            aria-describedby="pitch-notes"
            className="grid size-7 place-items-center rounded-full border-2 border-chalk/70 font-display text-[15px] leading-none font-bold text-chalk hover:bg-chalk/15 focus-visible:outline-3 focus-visible:outline-yellow"
          >
            ?
          </button>
          <span
            id="pitch-notes"
            role="tooltip"
            className="pointer-events-none invisible absolute top-[calc(100%+8px)] right-0 z-30 flex w-[min(300px,80vw)] flex-col gap-1.5 rounded-lg bg-card px-3 py-2.5 text-left text-[13px] leading-snug text-ink opacity-0 shadow-popover transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
          >
            {notes.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </span>
        </span>
      )}
    </div>
  )
}
