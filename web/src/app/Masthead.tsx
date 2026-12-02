import { Logo } from './Logo'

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
