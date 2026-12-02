import { GitHubIcon, NewsIcon, PdfIcon, PosterIcon } from '@/components/icons/linkIcons'

export type FooterLink = {
  icon: React.ReactNode
  text: string
  sub: string
  /** Leave out for something not published yet. */
  href?: string
  external?: boolean
  /** Saves the file instead of opening it. */
  download?: boolean
}

export const RESEARCH: FooterLink[] = [
  {
    icon: <PdfIcon />,
    text: 'Download full thesis',
    sub: 'Honours project, PDF, 3 MB',
    // Served from web/public/thesis.pdf; "Coming soon" until that file is added.
    href: import.meta.env.HAS_THESIS ? '/thesis.pdf' : undefined,
    download: true,
  },
  { icon: <PosterIcon />, text: 'Research poster', sub: 'The findings on one page' },
  { icon: <NewsIcon />, text: 'Article summary', sub: 'A short read on the findings' },
]

export const CODE: FooterLink[] = [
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
