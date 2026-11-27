/**
 * The filter model.
 *
 * A filter is a field, an operator and a value. Filters combine with AND or OR.
 *
 * Two rules keep this safe, because filter values travel in the URL:
 *
 *   1. The field must be in FIELDS below. A column name is never taken from
 *      user input, so a crafted link cannot make the query mean something
 *      other than what the interface shows.
 *   2. The value is always escaped by sqlText(), which doubles single quotes.
 *      "AS Roma" and "O'Neill" both survive.
 */

import { sqlText } from './queries'

/** Which operators each kind of field allows. */
export type Operator =
  | '='
  | '!='
  | '<'
  | '<='
  | '>'
  | '>='
  | 'between'
  | 'contains'
  | 'anyOf'
  | 'is'

export type FieldKind = 'number' | 'text' | 'boolean'

export type FieldSpec = {
  /** Name shown to the user. */
  label: string
  /** Column as DuckDB knows it, already qualified with its table. */
  column: string
  kind: FieldKind
  operators: Operator[]
  /** Tables that have to be joined for this column. */
  needs?: 'matches'
}

/**
 * Every field that can be filtered on.
 *
 * This doubles as the whitelist. Nothing outside it can be filtered.
 */
export const FIELDS = {
  xG: {
    label: 'xG',
    column: 's.statsbomb_xg',
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between'],
  },
  outcome: {
    label: 'Outcome',
    column: 's.outcome',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  bodyPart: {
    label: 'Body part',
    column: 's.body_part',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  shotType: {
    label: 'Shot type',
    column: 's.shot_type',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  playPattern: {
    label: 'Play pattern',
    column: 's.play_pattern',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  team: {
    label: 'Team',
    column: 's.team',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  player: {
    label: 'Player',
    column: 's.player_name',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  minute: {
    label: 'Minute',
    column: 's.minute',
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between'],
  },
  x: {
    label: 'Distance from own goal',
    column: '(120 - s.x)',
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between'],
  },
  y: {
    label: 'Across the pitch',
    column: 's.y',
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between'],
  },
  freezeFrame: {
    label: 'Has freeze frame',
    column: 's.has_freeze_frame',
    kind: 'boolean',
    operators: ['is'],
  },
  competition: {
    label: 'Competition',
    column: 'm.competition_name',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
    needs: 'matches',
  },
  season: {
    label: 'Season',
    column: 'm.season_name',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
    needs: 'matches',
  },
} as const satisfies Record<string, FieldSpec>

export type FieldKey = keyof typeof FIELDS

/** The keys a URL is allowed to name. Anything else is ignored. */
const FIELD_KEYS = Object.keys(FIELDS) as FieldKey[]

export function isFieldKey(key: string): key is FieldKey {
  return (FIELD_KEYS as string[]).includes(key)
}

export type Filter = {
  /** Unique so React can track it and so removing one is unambiguous. */
  id: string
  field: FieldKey
  operator: Operator
  /** A single value, or two for 'between'. */
  value: string
  value2?: string
  /** How this filter joins to the ones before it. */
  conjunction: 'AND' | 'OR'
}

let nextId = 0
function makeId(): string {
  return `f${nextId++}`
}

/**
 * Add a filter, guessing a sensible operator for the field.
 *
 * This is what happens when a value is clicked on screen.
 */
export function filterFor(field: FieldKey, value: string | number | boolean): Filter {
  const spec = FIELDS[field]
  // Numbers default to >= rather than = because clicking a value almost always
  // means "this and worse", never "exactly this". Booleans need their own
  // operator because IS TRUE is not the same as = TRUE for a nullable column.
  const operator: Operator =
    spec.kind === 'number' ? '>=' : spec.kind === 'boolean' ? 'is' : '='
  return {
    id: makeId(),
    field,
    operator,
    value: String(value),
    conjunction: 'AND',
  }
}

/** Does this filter already exist? Used to avoid stacking duplicates. */
export function sameFilter(a: Filter, b: Filter): boolean {
  return (
    a.field === b.field &&
    a.operator === b.operator &&
    a.value === b.value &&
    a.value2 === b.value2
  )
}

export function addFilter(draft: Filter[], filter: Filter): Filter[] {
  if (draft.some((f) => sameFilter(f, filter))) return draft
  return [...draft, filter]
}

export function updateFilter(
  draft: Filter[],
  id: string,
  patch: Partial<Omit<Filter, 'id'>>,
): Filter[] {
  return draft.map((f) => (f.id === id ? { ...f, ...patch } : f))
}

export function removeFilter(draft: Filter[], id: string): Filter[] {
  return draft.filter((f) => f.id !== id)
}

/**
 * Turn one filter into SQL.
 *
 * Returns null if the filter is incomplete, so a half-typed filter never
 * reaches the query.
 */
export function filterToSql(filter: Filter): string | null {
  const spec = FIELDS[filter.field]
  const value = filter.value.trim()

  if (spec.kind === 'boolean') {
    if (value !== 'true' && value !== 'false') return null
    return `${spec.column} IS ${value === 'true' ? 'TRUE' : 'FALSE'}`
  }

  if (!value) return null

  switch (filter.operator) {
    case '=':
      return `${spec.column} = ${sqlText(value)}`
    case '!=':
      return `${spec.column} != ${sqlText(value)}`
    case 'contains':
      return `${spec.column} ILIKE ${sqlText(`%${value}%`)}`
    case 'anyOf': {
      // Comma separated, so "Left Foot,Right Foot" works.
      const parts = value
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
      if (!parts.length) return null
      return `${spec.column} IN (${parts.map(sqlText).join(', ')})`
    }
    case '<':
    case '<=':
    case '>':
    case '>=': {
      const n = Number(value)
      if (Number.isNaN(n)) return null
      return `${spec.column} ${filter.operator} ${n}`
    }
    case 'between': {
      const lo = Number(value)
      const hi = Number(filter.value2 ?? '')
      if (Number.isNaN(lo) || Number.isNaN(hi)) return null
      return `${spec.column} BETWEEN ${lo} AND ${hi}`
    }
    default:
      return null
  }
}

/**
 * The whole set as one SQL condition, or null if it is empty or incomplete.
 *
 * Each filter except the first carries the word that joins it to the one before
 * it, so `xG >= 0.3 AND Penalty` and `xG >= 0.3 OR Penalty` both come out
 * right. Filters that are still incomplete are skipped rather than silently
 * widening the result, and if every one is incomplete the result is null so
 * nothing is filtered at all.
 */
export function filtersToSql(filters: Filter[]): string | null {
  const parts: string[] = []

  for (const filter of filters) {
    const sql = filterToSql(filter)
    if (!sql) continue

    if (parts.length === 0) {
      parts.push(sql)
    } else {
      // The word lives on the filter that follows, not the one before.
      parts.push(filter.conjunction === 'OR' ? 'OR' : 'AND', sql)
    }
  }

  if (!parts.length) return null

  return parts.join(' ')
}

/**
 * Human readable, for the badges.
 *
 * Values clicked straight off the plot carry full float precision
 * (70.45693720280495), which would run a badge the width of the band. Four
 * significant digits keeps it compact without changing what the filter
 * means; the SQL still uses the exact value.
 */
export function describeFilter(filter: Filter): string {
  const spec = FIELDS[filter.field]
  const value =
    filter.operator === 'between'
      ? `${displayValue(filter.value)} and ${displayValue(filter.value2 ?? '')}`
      : displayValue(filter.value)
  // Trimmed, so an unfinished condition reads "xG >=" rather than trailing off.
  return `${spec.label} ${filter.operator} ${value}`.trim()
}

/** Round long floats for display; text values pass through untouched. */
function displayValue(value: string): string {
  const n = Number(value)
  if (!value.trim() || !Number.isFinite(n)) return value
  if (Number.isInteger(n)) return value
  return String(Number(n.toPrecision(4)))
}

/* --- URL ------------------------------------------------------------------ */

/**
 * Serialise to the query string.
 *
 * Format: f=field:operator:value,second&conj=OR,AND
 * Anything unparseable is dropped rather than thrown, so a hand-edited or
 * stale link degrades to fewer filters instead of an error.
 */
export function filtersToUrl(filters: Filter[]): string {
  const parts: string[] = []

  for (const f of filters) {
    const value = f.value2 ? `${f.value},${f.value2}` : f.value
    parts.push(`f=${encodeURIComponent(`${f.field}:${f.operator}:${value}`)}`)
  }

  if (filters.length > 1) {
    const conj = filters.map((f) => f.conjunction).join(',')
    parts.push(`conj=${conj}`)
  }

  return parts.join('&')
}

export function filtersFromUrl(search: string): Filter[] {
  const p = new URLSearchParams(search)
  const conjunction = (p.get('conj') ?? '').split(',').filter(Boolean)
  const filters: Filter[] = []

  for (const raw of p.getAll('f')) {
    // Split on the first two colons so a value may itself contain colons.
    const parts = raw.split(':')
    if (parts.length < 3) continue

    // noUncheckedIndexedAccess: a short array destructure may yield undefined.
    const [field, operator, ...rest] = parts
    if (!field || !operator) continue
    if (!isFieldKey(field)) continue

    const spec = FIELDS[field]
    if (!(spec.operators as readonly string[]).includes(operator)) continue

    const value = rest.join(':')
    const [a, b] = value.split(',')

    filters.push({
      id: makeId(),
      field,
      operator: operator as Operator,
      value: a ?? '',
      value2: b,
      conjunction: (conjunction[filters.length] as 'AND' | 'OR') ?? 'AND',
    })
  }

  return filters
}