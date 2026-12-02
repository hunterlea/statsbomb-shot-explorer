import type { ReactNode } from 'react'
import { Logo } from './Logo'

/**
 * The site's header, so the page looks the same before and after. On a phone
 * a minimised shot sits here (`shot`), in place of the How to Use link.
 */
export function Masthead({ shot }: { shot?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b-[3px] border-yellow bg-chalk text-ink">
      <div className="mx-auto flex max-w-[1600px] items-center gap-2.5 px-[clamp(16px,3vw,40px)] py-2.5">
        <Logo size={30} />
        <span className="font-display text-[24px] font-bold tracking-[0.01em] whitespace-nowrap">xG Shot Explorer</span>
        {shot ? (
          <div className="ml-auto">{shot}</div>
        ) : (
          <nav aria-label="Site" className="ml-auto">
            <a href="#how-to-use" className="text-[15px] font-semibold whitespace-nowrap text-ink underline-offset-[3px] hover:underline">
              How to Use
            </a>
          </nav>
        )}
      </div>
    </header>
  )
}
