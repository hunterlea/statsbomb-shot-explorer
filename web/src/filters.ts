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

import { hasPredictions } from './db/duck'
import { prettyName, sqlText } from './queries'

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

/** Which section of the "Add filter" menu a field sits in. */
export type FieldGroup = 'Match' | 'Shot' | 'xG'

export type FieldSpec = {
  /** Name shown to the user. */
  label: string
  /** One line under the title in the filter editor. */
  hint: string
  /** Menu section. Fields without one are URL-only. */
  group?: FieldGroup
  /** Unit shown after a number, if any. */
  unit?: string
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
    label: 'StatsBomb xG',
    hint: "StatsBomb's own expected goals for the shot",
    group: 'xG',
    column: 's.statsbomb_xg',
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between'],
  },
  outcome: {
    label: 'Outcome',
    hint: 'What happened to the shot',
    group: 'Shot',
    column: 's.outcome',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  bodyPart: {
    label: 'Body part',
    hint: 'What the shot was struck with',
    group: 'Shot',
    column: 's.body_part',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  shotType: {
    label: 'Shot type',
    hint: 'Open play, free kick, corner or penalty',
    group: 'Shot',
    column: 's.shot_type',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  playPattern: {
    label: 'Play pattern',
    hint: 'How the move that led to the shot started',
    group: 'Shot',
    column: 's.play_pattern',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  team: {
    label: 'Team',
    hint: 'Team taking the shot',
    group: 'Match',
    column: 's.team',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  player: {
    label: 'Player',
    hint: 'Player taking the shot',
    group: 'Shot',
    column: 's.player_name',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  minute: {
    label: 'Minute',
    hint: 'Minute of the match the shot was taken',
    group: 'Shot',
    column: 's.minute',
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between'],
  },
  distanceToGoal: {
    label: 'Distance to goal',
    hint: 'Yards from the shot to the centre of the goal',
    group: 'Shot',
    unit: 'yd',
    // Worked out from the shot location, so it exists for every shot and
    // does not depend on the freeze-frame measures in build.R.
    column: 'sqrt(pow(120 - s.x, 2) + pow(40 - s.y, 2))',
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between'],
  },
  x: {
    label: 'Distance from own goal',
    hint: 'Yards along the pitch from the shooting team\'s own goal line',
    unit: 'yd',
    // StatsBomb measures x from the shooting team's own goal line (0) towards
    // the goal they attack (120), so x itself is the distance from their own
    // goal. 120 - x would be the distance from the goal being attacked.
    column: 's.x',
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between'],
  },
  y: {
    label: 'Across the pitch',
    hint: 'Yards from the left touchline, as the shooting team attacks',
    unit: 'yd',
    column: 's.y',
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between'],
  },
  freezeFrame: {
    label: 'Has freeze frame',
    hint: 'Whether player positions were recorded for the shot',
    group: 'Shot',
    column: 's.has_freeze_frame',
    kind: 'boolean',
    operators: ['is'],
  },
  inModelSet: {
    label: 'In modelling set',
    hint: 'Men\'s open-play shots the xG models were fitted and tested on',
    group: 'xG',
    column: 's.in_model_set',
    kind: 'boolean',
    operators: ['is'],
  },
  /**
   * Training or test, among the shots that were modelled. Not in the menu:
   * the shot bar's split control sets it. Needs predictions.parquet.
   */
  dataSplit: {
    label: 'Training or test',
    hint: 'Which side of the modelling split a shot fell on',
    column: 's.shot_id',
    kind: 'text',
    operators: ['='],
  },
  excludedReason: {
    label: 'Why not modelled',
    hint: 'Why a shot is outside the modelling set',
    group: 'xG',
    column: 's.excluded_reason',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
  },
  underPressure: {
    label: 'Under pressure',
    hint: 'StatsBomb tagged the shooter as under pressure',
    group: 'Shot',
    column: 's.under_pressure',
    kind: 'boolean',
    operators: ['is'],
  },
  competition: {
    label: 'Competition',
    hint: 'Pick one or more competitions',
    group: 'Match',
    column: 'm.competition_name',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf'],
    needs: 'matches',
  },
  season: {
    label: 'Season',
    hint: 'Pick one or more seasons',
    group: 'Match',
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

  if (filter.field === 'dataSplit') {
    // Only shots with a prediction have a split, so this asks predictions.
    // Without that file the filter is ignored rather than breaking the query.
    if (!hasPredictions || (value !== 'train' && value !== 'test')) return null
    return `CAST(s.shot_id AS VARCHAR) IN (SELECT CAST(shot_id AS VARCHAR) FROM predictions WHERE "set" = ${sqlText(value)})`
  }

  if (spec.kind === 'boolean') {
    if (value !== 'true' && value !== 'false') return null
    // StatsBomb leaves flags like under_pressure empty rather than false, so
    // "no" has to include the nulls.
    return `${spec.column} ${value === 'true' ? 'IS TRUE' : 'IS NOT TRUE'}`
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
      const parts = splitList(value)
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
      // Number('') is 0, so a blank upper bound has to be caught first.
      const hiText = (filter.value2 ?? '').trim()
      if (!hiText) return null
      const lo = Number(value)
      const hi = Number(hiText)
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
 * Format: f=field:operator:value&conj=OR,AND. Only 'between' carries a second
 * value, written as value,second. Every other operator keeps its value
 * whole, so an 'any of' list like "Head,Left Foot,Right Foot" survives.
 * Anything unparseable is dropped rather than thrown, so a hand-edited or
 * stale link degrades to fewer filters instead of an error.
 */
export function filtersToUrl(filters: Filter[]): string {
  const parts: string[] = []

  for (const f of filters) {
    const value = f.operator === 'between' ? `${f.value},${f.value2 ?? ''}` : f.value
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

    let value = rest.join(':')
    // Lists used to be comma separated. Names can hold commas, so they are now
    // joined with a bar; an older link on a closed-list field still loads.
    if (operator === 'anyOf' && !value.includes(LIST_SEP) && field !== 'team' && field !== 'player') {
      value = value.split(',').map((v) => v.trim()).filter(Boolean).join(LIST_SEP)
    }
    // Only a range has two values. Splitting every value on commas used to
    // cut an 'any of' list down to its first two entries.
    let a = value
    let b: string | undefined
    if (operator === 'between') {
      const comma = value.indexOf(',')
      a = comma >= 0 ? value.slice(0, comma) : value
      b = comma >= 0 ? value.slice(comma + 1) : undefined
    }

    filters.push({
      id: makeId(),
      field,
      operator: operator as Operator,
      value: a,
      value2: b,
      conjunction: (conjunction[filters.length] as 'AND' | 'OR') ?? 'AND',
    })
  }

  return filters
}
/* --- One filter per field ------------------------------------------------- */

/*
 * The search bar keeps at most one filter per field, which is how the editor
 * reads: pick a field, set its value, done. The general model above still
 * allows more, so an older link with two conditions on one field still loads.
 */

/** The filter already set on a field, if any. */
export function filterOnField(filters: Filter[], field: FieldKey): Filter | undefined {
  return filters.find((f) => f.field === field)
}

/** Replace the filter on a field, or remove it when `next` is null. */
export function setFieldFilter(
  filters: Filter[],
  field: FieldKey,
  next: Omit<Filter, 'id' | 'field' | 'conjunction'> | null,
): Filter[] {
  const rest = filters.filter((f) => f.field !== field)
  if (!next) return rest
  const existing = filterOnField(filters, field)
  const filter: Filter = {
    id: existing?.id ?? makeId(),
    field,
    conjunction: 'AND',
    ...next,
  }
  // Keep its place in the row if it was already there.
  if (!existing) return [...rest, filter]
  return filters.filter((f) => f.field !== field || f.id === existing.id).map((f) =>
    f.id === existing.id ? filter : f,
  )
}

/** The value half of a chip, in words: "0 to 18 yd", "Head, Left Foot". */
export function chipValue(filter: Filter): string {
  const spec: FieldSpec = FIELDS[filter.field]
  const unit = spec.unit ? ` ${spec.unit}` : ''
  const v = displayValue(filter.value)
  switch (filter.operator) {
    case 'is':
      return filter.value === 'true' ? 'Yes' : 'No'
    case 'between':
      return `${v} to ${displayValue(filter.value2 ?? '')}${unit}`
    case '>=':
      return `at least ${v}${unit}`
    case '<=':
      return `at most ${v}${unit}`
    case '>':
      return `over ${v}${unit}`
    case '<':
      return `under ${v}${unit}`
    case 'contains':
      return `contains "${filter.value}"`
    case 'anyOf':
      return splitList(filter.value).map(prettyName).join(', ')
    case '!=':
      return `not ${v}${unit}`
    default:
      return `${v}${unit}`
  }
}

/** Fields in the "Add filter" menu, in menu order, grouped. */
export function menuFields(): { group: FieldGroup; fields: FieldKey[] }[] {
  const groups: FieldGroup[] = ['Match', 'Shot', 'xG']
  return groups.map((group) => ({
    group,
    fields: (Object.keys(FIELDS) as FieldKey[]).filter(
      (k) => (FIELDS[k] as FieldSpec).group === group,
    ),
  }))
}

/* --- Lists of values: one pill each --------------------------------------- */

/*
 * A field filtered by several exact values keeps them in one 'any of' filter,
 * so they are ORed together while different fields are ANDed. Each value shows
 * as its own pill. They are joined with a bar rather than a comma because
 * player and team names can contain commas.
 */

export const LIST_SEP = '|'

export function splitList(value: string): string[] {
  return value
    .split(LIST_SEP)
    .map((v) => v.trim())
    .filter(Boolean)
}

/** The exact values picked on a field: an 'any of' list, or a single '='. */
export function valuesOnField(filters: Filter[], field: FieldKey): string[] {
  const f = filterOnField(filters, field)
  if (!f) return []
  if (f.operator === 'anyOf') return splitList(f.value)
  if (f.operator === '=') return f.value.trim() ? [f.value.trim()] : []
  return []
}

/** Replace a field's values; an empty list removes the filter. */
export function setValues(filters: Filter[], field: FieldKey, values: string[]): Filter[] {
  const unique = [...new Set(values.map((v) => v.trim()).filter(Boolean))]
  return setFieldFilter(filters, field, unique.length ? { operator: 'anyOf', value: unique.join(LIST_SEP) } : null)
}

/** Add one exact value to a field, keeping the ones already there. */
export function addValue(filters: Filter[], field: FieldKey, value: string): Filter[] {
  return setValues(filters, field, [...valuesOnField(filters, field), value])
}

/** Remove one value from a field, leaving the rest. */
export function removeValue(filters: Filter[], field: FieldKey, value: string): Filter[] {
  return setValues(
    filters,
    field,
    valuesOnField(filters, field).filter((v) => v !== value),
  )
}

/** How many pills the filters make, for the badge on the filter button. */
export function pillCount(filters: Filter[]): number {
  return filters.reduce((n, f) => {
    if (!filterToSql(f)) return n
    return n + (f.operator === 'anyOf' ? splitList(f.value).length : 1)
  }, 0)
}
