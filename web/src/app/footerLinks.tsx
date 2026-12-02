import { DocIcon, GitHubIcon, NewsIcon, PosterIcon } from '@/components/icons/linkIcons'

export type FooterLink = {
  icon: React.ReactNode
  text: string
  sub: string
  /** Leave out for something not published yet. */
  href?: string
  external?: boolean
}

export const RESEARCH: FooterLink[] = [
  { icon: <DocIcon />, text: 'Thesis', sub: 'Honours project, PDF' },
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
