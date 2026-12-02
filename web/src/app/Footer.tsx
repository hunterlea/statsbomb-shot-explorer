import { ExternalLinkIcon } from '@/components/icons/icons'
import { CODE, type FooterLink, RESEARCH } from './footerLinks'

export function Footer() {
  return (
    <footer className="mt-auto border-t-4 border-yellow bg-chalk text-ink">
      <section aria-labelledby="about-title" className="mx-auto max-w-[1600px] px-4 pt-7 md:px-10 md:pt-10">
        <h2 id="about-title" className="m-0 mb-1.5 text-[13px] font-semibold text-muted">
          About
        </h2>
        <div className="flex max-w-[760px] flex-col gap-2 text-[14px] leading-[1.55] text-ink-soft">
          <p className="m-0">
            xG Shot Explorer is a website for exploring football shots from StatsBomb Open Data. It also shows the
            results of Alan Hunter and Rejoice Mhuru's honours project, which asks whether freeze-frame context
            improves expected goals (xG) models.
          </p>
          <ul>
            <li>
              <span className="font-semibold">Browse shots.</span> Every shot is drawn on a pitch. You start with a sample of 20,000 shots, and filters narrow it down.
            </li>
            <li>
              <span className="font-semibold">Filter.</span> Narrow by player, team or competition. For the shots used in the project's models, you can also filter by any model feature.
            </li>
            <li>
              <span className="font-semibold">See one shot in detail.</span> Open a shot to see where the ball went and StatsBomb's xG. Show or hide the freeze-frame data to see what it adds, which is the question the project set out to test.
            </li>
            <li>
              <span className="font-semibold">Compare the models.</span> Filter to "Modelled" shots to compare xG from the project's five models, each fitted as both a logistic regression and XGBoost, using Statsbomb's xG as a benchmark.
            </li>
          </ul>
        </div>
      </section>
      <div className="mx-auto flex max-w-[1600px] flex-col gap-7 px-4 pt-7 pb-6 md:grid md:grid-cols-[minmax(0,1.6fr)_repeat(2,minmax(0,1fr))] md:gap-10 md:px-10 md:pt-10 md:pb-8">
        <div className="flex min-w-0 flex-col gap-3.5">
          <a
            href="https://github.com/hudl/open-data"
            target="_blank"
            rel="noopener noreferrer"
            className="self-start"
            aria-label="StatsBomb Open Data (opens in a new tab)"
          >
            <img src="/statsbomb-logo.png" alt="StatsBomb" width={200} height={32} className="block h-auto w-[200px]" />
          </a>
          <p className="m-0 max-w-[380px] text-[14px] leading-[1.55] text-ink-soft">
            Shot data from{' '}
            <a
              href="https://github.com/hudl/open-data"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-ink"
            >
              StatsBomb Open Data
            </a>
            . StatsBomb xG is StatsBomb's own model. M1 to M5 come from Alan Hunter and Rejoice Mhuru's honours project.
          </p>
          <p className="m-0 max-w-[380px] text-[13px] leading-[1.5] text-muted">
            The data belongs to StatsBomb and is used under their{' '}
            <a
              href="https://github.com/hudl/open-data/blob/master/LICENSE.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              Public Data User Agreement
            </a>
            . The analysis here is ours, not StatsBomb's.
          </p>
        </div>
        <Column title="Research" links={RESEARCH} />
        <Column title="Code" links={CODE} />
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1600px] flex-col items-start justify-between gap-x-6 gap-y-2 px-4 py-3.5 text-[13px] text-muted md:flex-row md:items-center md:px-10">
          <span>
            Created by{' '}
            <span className="font-semibold text-ink">Leanne Hunter</span>{' '}
            · Research and models by{' '}
            <span className="font-semibold text-ink">Alan Hunter</span> and{' '}
            <span className="font-semibold text-ink">Rejoice Mhuru</span>
          </span>
          <span>
            © 2026 Leanne Hunter · Code under the{' '}
            <a
              href="https://github.com/hunterlea/statsbomb-shot-explorer/blob/main/LICENSE"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              MIT licence
            </a>{' '}
            · Not affiliated with or endorsed by StatsBomb or Hudl
          </span>
        </div>
      </div>
    </footer>
  )
}

function Column({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <nav aria-label={title} className="flex min-w-0 flex-col gap-1.5">
      <h2 className="m-0 text-[13px] font-semibold text-muted">{title}</h2>
      <ul className="m-0 list-none p-0">
        {links.map((l) => (
          <li key={l.text}>
            <LinkRow link={l} />
          </li>
        ))}
      </ul>
    </nav>
  )
}

function LinkRow({ link }: { link: FooterLink }) {
  const body = (
    <>
      <span className="mt-0.5 text-grass">{link.icon}</span>
      <span className="min-w-0">
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span className={link.href ? 'underline-offset-[3px] group-hover:underline' : undefined}>
            {link.href && link.external ? <WithExternalIcon text={link.text} /> : link.text}
          </span>
          {!link.href && (
            <span className="rounded-full bg-yellow-soft px-2 py-px text-[12px] font-bold text-yellow-ink">
              Coming soon
            </span>
          )}
        </span>
        <span className="block text-[12px] font-normal text-muted">{link.sub}</span>
      </span>
    </>
  )
  const cls = 'flex min-h-11 items-start gap-2.5 py-1.5 text-[15px] font-semibold text-ink no-underline'
  if (!link.href) return <div className={cls}>{body}</div>
  return (
    <a
      href={link.href}
      className={`${cls} group`}
      {...(link.download ? { download: '' } : {})}
      {...(link.external && link.href !== '#'
        ? { target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${link.text}, ${link.sub} (opens in a new tab)` }
        : {})}
    >
      {body}
    </a>
  )
}

/** The text with the external-link icon glued to its last word, so the icon never wraps onto a line of its own. */
function WithExternalIcon({ text }: { text: string }) {
  const cut = text.lastIndexOf(' ')
  return (
    <span>
      {cut >= 0 ? text.slice(0, cut + 1) : ''}
      <span className="whitespace-nowrap">
        {text.slice(cut + 1)}
        <span className="ml-1.5 inline-block align-[-1px]">
          <ExternalLinkIcon size={12} />
        </span>
      </span>
    </span>
  )
}
