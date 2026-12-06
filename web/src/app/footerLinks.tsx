import { GitHubIcon } from '@/components/icons/linkIcons'

export type FooterLink = {
  icon: React.ReactNode
  text: string
  sub: string
  href?: string
  external?: boolean
}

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
