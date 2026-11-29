/**
 * The footer: chalk white under a yellow line, like the header.
 *
 * StatsBomb's Public Data User Agreement (clause 1.4) asks anyone publishing
 * analysis of the data to credit StatsBomb with their logo, so both are here.
 * The agreement also says published analysis is not necessarily StatsBomb's
 * own view, which the line under the credit repeats.
 *
 * Placeholders in [BRACKETS] are still to be filled in, and links marked
 * "Coming soon" have no target yet.
 */

/** When the data was downloaded from StatsBomb's open-data repository. */
const DATA_DATE = '[DATA DATE]'

type FooterLink = {
  icon: React.ReactNode
  text: string
  sub: string
  /** Leave out for something not published yet. */
  href?: string
  external?: boolean
}

const RESEARCH: FooterLink[] = [
  { icon: <DocIcon />, text: 'Read the thesis', sub: 'Honours project, PDF', href: '#', external: true }, // [THESIS LINK],
  { icon: <PosterIcon />, text: 'Research poster', sub: 'The findings on one page' },
  { icon: <NewsIcon />, text: 'Article summary', sub: 'A short read on the findings' },
]

const CODE: FooterLink[] = [
  // The project's name as the title, and whose account it is under it.
  {
    icon: <GitHubIcon />,
    text: 'Honours-Project-xG',
    sub: 'alangrayhunter',
    href: 'https://github.com/alangrayhunter/Honours-Project-xG',
    external: true,
  },
  {
    icon: <GitHubIcon />,
    text: 'statsbomb-shot-explorer',
    sub: 'hunterlea',
    href: 'https://github.com/hunterlea/statsbomb-shot-explorer',
    external: true,
  },
]

const CONTACT: FooterLink[] = [
  { icon: <MailIcon />, text: 'Email us', sub: '[EMAIL ADDRESS]', href: 'mailto:[EMAIL ADDRESS]' },
  { icon: <GlobeIcon />, text: 'Our website', sub: '[WEBSITE NAME]' },
]

export function Footer() {
  return (
    <footer className="mt-auto border-t-[3px] border-yellow bg-chalk text-ink">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-7 px-4 pt-7 pb-6 md:grid md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] md:gap-10 md:px-10 md:pt-10 md:pb-8">
        <div className="flex min-w-0 flex-col gap-3.5">
          <a
            href="https://github.com/statsbomb/open-data"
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
              href="https://github.com/statsbomb/open-data"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-ink"
            >
              StatsBomb Open Data
            </a>
            , downloaded {DATA_DATE}. StatsBomb xG is StatsBomb's own. M1 to M5 are models from the thesis.
          </p>
          <p className="m-0 max-w-[380px] text-[13px] leading-[1.5] text-muted">
            The data belongs to StatsBomb and is used under their{' '}
            <a
              href="https://github.com/hudl/open-data/blob/master/LICENSE.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              open data terms
            </a>
            . The analysis here is ours, not StatsBomb's.
          </p>
        </div>
        <Column title="The research" links={RESEARCH} />
        <Column title="Code" links={CODE} />
        <Column title="Contact us" links={CONTACT} />
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1600px] flex-col items-start justify-between gap-x-6 gap-y-2 px-4 py-3.5 text-[13px] text-muted md:flex-row md:items-center md:px-10">
          <span>
            Created by{' '}
            <a href="https://github.com/hunterlea" target="_blank" rel="noopener noreferrer" className="font-semibold text-ink">
              hunterlea
            </a>{' '}
            · Research and models by{' '}
            <a
              href="https://github.com/alangrayhunter"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-ink"
            >
              Alan Hunter
            </a>{' '}
            and <span className="font-semibold text-ink">Rejoice [SURNAME]</span>
          </span>
          <span>
            © 2026 · Code under the{' '}
            <a
              href="https://github.com/hunterlea/statsbomb-shot-explorer/blob/main/LICENSE"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              MIT licence
            </a>{' '}
            · Not affiliated with or endorsed by StatsBomb
          </span>
        </div>
      </div>
    </footer>
  )
}

function Column({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <nav aria-label={title} className="flex min-w-0 flex-col gap-1.5">
      <h2 className="m-0 text-[12px] font-bold tracking-[0.08em] text-muted uppercase">{title}</h2>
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
          {link.text}
          {link.href && link.external && <ExternalIcon />}
          {!link.href && (
            <span className="rounded-full bg-yellow-soft px-2 py-px text-[11px] font-bold tracking-[0.02em] text-yellow-ink">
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
      className={`${cls} hover:underline hover:underline-offset-[3px]`}
      {...(link.external && link.href !== '#'
        ? { target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${link.text}, ${link.sub} (opens in a new tab)` }
        : {})}
    >
      {body}
    </a>
  )
}

function Icon({ children, fill }: { children: React.ReactNode; fill?: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill={fill ? 'currentColor' : 'none'}
      stroke={fill ? 'none' : 'currentColor'}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      {children}
    </svg>
  )
}

function ExternalIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  )
}

function DocIcon() {
  return (
    <Icon>
      <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </Icon>
  )
}

function PosterIcon() {
  return (
    <Icon>
      <rect x="4" y="3" width="16" height="18" rx="1" />
      <path d="M8 7h8M8 11h3M13 11h3v6h-3zM8 15h3M8 17h3" />
    </Icon>
  )
}

function NewsIcon() {
  return (
    <Icon>
      <path d="M4 5h13v14H6a2 2 0 0 1-2-2z" />
      <path d="M17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5" />
    </Icon>
  )
}

function MailIcon() {
  return (
    <Icon>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </Icon>
  )
}

function GlobeIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </Icon>
  )
}

function GitHubIcon() {
  return (
    <Icon fill>
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z" />
    </Icon>
  )
}
