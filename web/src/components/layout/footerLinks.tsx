import { Icon } from '@/components/ui/icons'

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

export function DocIcon() {
  return (
    <Icon>
      <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </Icon>
  )
}

export function PosterIcon() {
  return (
    <Icon>
      <rect x="4" y="3" width="16" height="18" rx="1" />
      <path d="M8 7h8M8 11h3M13 11h3v6h-3zM8 15h3M8 17h3" />
    </Icon>
  )
}

export function NewsIcon() {
  return (
    <Icon>
      <path d="M4 5h13v14H6a2 2 0 0 1-2-2z" />
      <path d="M17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5" />
    </Icon>
  )
}

export function GitHubIcon() {
  return (
    <Icon fill>
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z" />
    </Icon>
  )
}
