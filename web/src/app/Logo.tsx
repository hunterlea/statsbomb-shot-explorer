/** The site's mark: a shot travelling towards goal. public/favicon.svg is the same drawing. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="flex-none">
      <rect width="64" height="64" rx="15" fill="#1d6b3c" />
      <rect x="13" y="12" width="38" height="17" fill="#f6f8f1" opacity=".18" />
      <path d="M25 47.5L38.5 24" stroke="#ffd23f" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="0.1 5.2" fill="none" />
      <path d="M13 29V12h38v17" stroke="#f6f8f1" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="24" cy="48" r="8" fill="#ffd23f" stroke="#123a24" strokeWidth="2.2" />
    </svg>
  )
}
