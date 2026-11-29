/** StatsBomb measures the pitch in yards. The site shows metres. */
export const YARD = 0.9144

/** Decimal places for every xG value on the site. */
export const XG_DIGITS = 3

/** An xG value to three places, or a dash when there is none. */
export function formatXg(value: number | null | undefined): string {
  return value != null && Number.isFinite(value) ? value.toFixed(XG_DIGITS) : '—'
}
