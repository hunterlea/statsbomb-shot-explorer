import { GitHubIcon, PdfIcon } from '@/components/icons/linkIcons'

export type FooterLink = {
  icon: React.ReactNode
  text: string
  sub: string
  href?: string
  external?: boolean
  /** Saves the file instead of opening it. */
  download?: boolean
}

export const RESEARCH: FooterLink[] = [
  {
    icon: <PdfIcon />,
    text: 'Download full thesis',
    sub: "'Spatially enhanced xG: Does freeze-frame context improve shot outcome prediction in football?' by Alan Hunter and Rejoice Mhuru",
    // Served from web/public/thesis.pdf. Without that file the row shows as plain text.
    href: import.meta.env.HAS_THESIS ? '/thesis.pdf' : undefined,
    download: true,
  },
  // { 
  //   icon: <PosterIcon />, 
  //   text: 'View research poster', 
  //   sub: 'The findings on one page' ,
  //   external: true,
  //   href: ''
  // },
  // { 
  //   icon: <NewsIcon />,
  //   text: 'Read article summary', 
  //   sub: 'A short article written by Alan Hunter on the findings',
  //   external: true,
  //   href: ''
  // },
]

export const CODE: FooterLink[] = [
  {
    icon: <GitHubIcon />,
    text: 'spatial-xG',
    sub: 'alangrayhunter',
    href: 'https://github.com/alangrayhunter/spatial-xG',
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
