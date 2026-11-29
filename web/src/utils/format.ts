/** What shows where a value is not recorded. */
export const MISSING = '—'

/** Decimal places for every xG value on the site. */
export const XG_DIGITS = 3

/** An xG value to three places, or a dash when there is none. */
export function formatXg(value: number | null | undefined): string {
  return value != null && Number.isFinite(value) ? value.toFixed(XG_DIGITS) : MISSING
}

/** A whole number with thousands separators: 101,227. */
export function formatCount(n: number): string {
  return n.toLocaleString()
}

/** A number to at most two decimal places, with no trailing zeros. */
export function formatDecimal(n: number): string {
  return String(Number.isInteger(n) ? n : Number(n.toFixed(2)))
}

/** A difference with its sign, using a true minus: +0.012, −0.4. */
export function formatSigned(n: number, digits: number): string {
  return `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}`
}

/** One value from a shot's row, as the panels show it. */
export function formatField(value: unknown): string {
  if (value == null || value === '') return MISSING
  if (value === true || value === 'true') return 'Yes'
  if (value === false || value === 'false') return 'No'
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2)
  return String(value)
}

/**
 * Nicer names for the competitions StatsBomb labels awkwardly.
 *
 * Only for display. The real value is always what gets used in the query, so
 * renaming can never change which rows come back.
 */
const PRETTY_NAMES: Record<string, string> = {
  '1. Bundesliga': 'Bundesliga',
  'Indian Super league': 'Indian Super League',
  'Major League Soccer': 'MLS',
  'African Cup of Nations': 'African Cup of Nations',
  'North American League': 'North American League',
  'Liga Profesional': 'Liga Profesional',
}

export function prettyName(name: string): string {
  return PRETTY_NAMES[name] ?? name
}
