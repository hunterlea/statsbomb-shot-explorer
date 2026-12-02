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

import { GROUPS, GROUP_ORDER, type Feature, type GroupId } from './xgModels'
import { sqlText } from '@/utils/sql'
import { YARD } from '@/utils/units'
import { prettyName } from '@/utils/format'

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
  | 'noneOf'
  | 'notBetween'
  | 'is'

export type FieldKind = 'number' | 'text' | 'boolean'

/** Which section of the "Add filter" menu a field sits in. */
export type FieldGroup = 'Match' | 'Shot' | 'xG' | GroupId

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
  /** Words for under and over, such as Before and After for the minute. */
  words?: readonly [string, string]
  /** Show values through this, such as Men's for male. */
  display?: Record<string, string>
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
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between', 'notBetween'],
  },
  outcome: {
    label: 'Outcome',
    hint: 'What happened to the shot',
    group: 'Shot',
    column: 's.outcome',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf', 'noneOf'],
  },
  bodyPart: {
    label: 'Body part',
    hint: 'What the shot was struck with',
    group: 'Shot',
    column: 's.body_part',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf', 'noneOf'],
  },
  shotType: {
    label: 'Shot type',
    hint: 'Open play, free kick, corner or penalty',
    group: 'Shot',
    column: 's.shot_type',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf', 'noneOf'],
  },
  playPattern: {
    label: 'Play pattern',
    hint: 'How the move that led to the shot started',
    group: 'Shot',
    column: 's.play_pattern',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf', 'noneOf'],
  },
  team: {
    label: 'Team',
    hint: 'Team taking the shot',
    group: 'Match',
    column: 's.team',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf', 'noneOf'],
  },
  player: {
    label: 'Player',
    hint: 'Player taking the shot',
    group: 'Shot',
    column: 's.player_name',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf', 'noneOf'],
  },
  minute: {
    label: 'Minute',
    hint: 'Minute of the match the shot was taken',
    group: 'Shot',
    column: 's.minute',
    kind: 'number',
    words: ['Before', 'After'],
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between', 'notBetween'],
  },
  distanceToGoal: {
    label: 'Distance to goal',
    hint: 'Metres from the shot to the centre of the goal',
    group: 'Shot',
    unit: 'm',
    // Worked out from the shot location, so it exists for every shot and
    // does not depend on the freeze-frame measures in build.R.
    column: `(sqrt(pow(120 - s.x, 2) + pow(40 - s.y, 2)) * ${YARD})`,
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between', 'notBetween'],
  },
  x: {
    label: 'Distance from own goal',
    hint: 'Metres along the pitch from the shooting team\'s own goal line',
    unit: 'm',
    // StatsBomb measures x from the shooting team's own goal line (0) towards
    // the goal they attack (120), so x itself is the distance from their own
    // goal. 120 - x would be the distance from the goal being attacked.
    column: `(s.x * ${YARD})`,
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between', 'notBetween'],
  },
  y: {
    label: 'Across the pitch',
    hint: 'Metres from the left touchline, as the shooting team attacks',
    unit: 'm',
    column: `(s.y * ${YARD})`,
    kind: 'number',
    operators: ['=', '!=', '<', '<=', '>', '>=', 'between', 'notBetween'],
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
    hint: "Men's open-play shots the models were trained and tested on",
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
    hint: 'Whether the models learned from this shot or were tested on it',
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
    operators: ['=', '!=', 'contains', 'anyOf', 'noneOf'],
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
    operators: ['=', '!=', 'contains', 'anyOf', 'noneOf'],
    needs: 'matches',
  },
  gender: {
    label: "Men's or women's",
    hint: "Men's or women's competitions",
    group: 'Match',
    column: 'm.competition_gender',
    kind: 'text',
    operators: ['=', '!=', 'anyOf', 'noneOf'],
    needs: 'matches',
    display: { male: "Men's", female: "Women's" },
  },
  season: {
    label: 'Season',
    hint: 'Pick one or more seasons',
    group: 'Match',
    column: 'm.season_name',
    kind: 'text',
    operators: ['=', '!=', 'contains', 'anyOf', 'noneOf'],
    needs: 'matches',
  },
} as const satisfies Record<string, FieldSpec>

export type BaseKey = keyof typeof FIELDS
/** A model feature from xgModels.ts, filtered on its own column. */
export type FeatureKey = `feat:${string}`
export type FieldKey = BaseKey | FeatureKey

/* --- Model features as filters ------------------------------------------- */

/*
 * Every one of the 54 model features can be filtered. Most are read from
 * their own column on shots.parquet, which only modelled shots have. A few
 * are the same thing as a field above (the minute, the body part), so they
 * use that field, which works for every shot.
 */

const SAME_AS: Record<string, BaseKey> = {
  DistToGoal: 'distanceToGoal',
  'shot.body_part.name': 'bodyPart',
  'play_pattern.name': 'playPattern',
  under_pressure: 'underPressure',
  minute: 'minute',
  'location.x': 'x',
  'location.y': 'y',
}

const TEXT_FEATURES = new Set(['assist_type', 'player_position', 'kp_height', 'shot.technique.name'])
const FLAG_FEATURES = new Set([
  'gk_in_triangle',
  'shot.first_time',
  'shot.aerial_won',
  'shot.one_on_one',
  'shot.open_goal',
  'is_home',
  'weak_foot',
  'shot.follows_dribble',
  'is_rebound',
  'd1_goalside',
])

/** Column names are checked against this list, never taken from a URL. */
const FEATURE_SPECS: Record<string, FieldSpec> = {}
for (const gid of GROUP_ORDER) {
  for (const f of GROUPS[gid].features) {
    if (SAME_AS[f.name]) continue
    const kind: FieldKind = TEXT_FEATURES.has(f.name) ? 'text' : FLAG_FEATURES.has(f.name) ? 'boolean' : 'number'
    FEATURE_SPECS[`feat:${f.name}`] = {
      label: f.label,
      hint: f.description,
      group: gid,
      unit: f.unit,
      column: f.unit === 'm' ? `(s."${(f.column ?? f.name).replace(/"/g, '')}" * ${YARD})` : `s."${(f.column ?? f.name).replace(/"/g, '')}"`,
      kind,
      operators:
        kind === 'text'
          ? ['=', '!=', 'anyOf', 'noneOf']
          : kind === 'boolean'
            ? ['is']
            : ['=', '!=', '<', '<=', '>', '>=', 'between', 'notBetween'],
      display: f.name === 'player_position' ? { att: 'Attacker', mid: 'Midfielder', def: 'Defender' } : undefined,
    }
  }
}

/** The field a model feature filters on. */
export function featureField(f: Feature): FieldKey {
  return SAME_AS[f.name] ?? `feat:${f.name}`
}

/** The column a field reads, without its table, for checking it exists. */
export function featureColumn(key: FieldKey): string | null {
  if (!key.startsWith('feat:')) return null
  const name = key.slice(5)
  for (const gid of GROUP_ORDER) {
    const f = GROUPS[gid].features.find((x) => x.name === name)
    if (f) return f.column ?? f.name
  }
  return null
}

export function isFeatureKey(key: FieldKey): key is FeatureKey {
  return key.startsWith('feat:')
}

export function fieldSpec(key: FieldKey): FieldSpec {
  if (isFeatureKey(key)) return FEATURE_SPECS[key]!
  return FIELDS[key]
}

export function isFieldKey(key: string): key is FieldKey {
  return key in FIELDS || key in FEATURE_SPECS
}

/** Every feature field, for the "Add filter" sheet and the range query. */
export const FEATURE_KEYS = Object.keys(FEATURE_SPECS) as FeatureKey[]

/** A value as people read it: Men's for male, the full competition name. */
export function shownValue(key: FieldKey, value: string): string {
  return fieldSpec(key).display?.[value] ?? prettyName(value)
}

/** Fields picked from a list of values, one pill each. */
export function isListField(key: FieldKey): boolean {
  return fieldSpec(key).kind === 'text' && key !== 'dataSplit'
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
  const spec = fieldSpec(field)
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
 * The two ends of a range: a number, null for an empty box, or undefined for
 * something that is not a number.
 */
function rangeBounds(filter: Filter): [number | null | undefined, number | null | undefined] {
  const read = (text: string | undefined) => {
    const t = (text ?? '').trim()
    if (!t) return null
    const n = Number(t)
    return Number.isNaN(n) ? undefined : n
  }
  return [read(filter.value), read(filter.value2)]
}

/**
 * Turn one filter into SQL.
 *
 * Returns null if the filter is incomplete, so a half-typed filter never
 * reaches the query.
 */
export function filterToSql(filter: Filter): string | null {
  const spec = fieldSpec(filter.field)
  const value = filter.value.trim()

  if (filter.field === 'dataSplit') {
    // Only shots with a prediction have a split; see usableFilters.
    if (value !== 'train' && value !== 'test') return null
    return `CAST(s.shot_id AS VARCHAR) IN (SELECT CAST(shot_id AS VARCHAR) FROM predictions WHERE "set" = ${sqlText(value)})`
  }

  if (spec.kind === 'boolean') {
    if (value !== 'true' && value !== 'false') return null
    // StatsBomb leaves flags like under_pressure empty rather than false, so
    // "no" has to include the nulls.
    // A model feature is empty for shots outside the modelling set, so "no"
    // there means a recorded no.
    if (isFeatureKey(filter.field)) return `${spec.column} = ${value === 'true' ? 'TRUE' : 'FALSE'}`
    return `${spec.column} ${value === 'true' ? 'IS TRUE' : 'IS NOT TRUE'}`
  }

  // A range with one box left empty is open at that end: the empty box means
  // "no limit", as its placeholder suggests.
  if (filter.operator === 'between' || filter.operator === 'notBetween') {
    const [lo, hi] = rangeBounds(filter)
    if (lo === undefined || hi === undefined || (lo === null && hi === null)) return null
    const not = filter.operator === 'notBetween'
    if (lo !== null && hi !== null) {
      return `${spec.column} ${not ? 'NOT BETWEEN' : 'BETWEEN'} ${Math.min(lo, hi)} AND ${Math.max(lo, hi)}`
    }
    if (lo !== null) return `${spec.column} ${not ? '<' : '>='} ${lo}`
    return `${spec.column} ${not ? '>' : '<='} ${hi}`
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
    case 'noneOf': {
      const parts = splitList(value)
      if (!parts.length) return null
      return `${spec.column} NOT IN (${parts.map(sqlText).join(', ')})`
    }
    case '<':
    case '<=':
    case '>':
    case '>=': {
      const n = Number(value)
      if (Number.isNaN(n)) return null
      return `${spec.column} ${filter.operator} ${n}`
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
/** Drop filters the loaded data cannot answer, such as a split without predictions.parquet. */
export function usableFilters(filters: Filter[], data: { predictions: boolean }): Filter[] {
  return data.predictions ? filters : filters.filter((f) => f.field !== 'dataSplit')
}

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
 * The filters as SQL, leaving out the ones on `field`. A field's options are
 * the values left by every other filter, so its own picks don't hide each
 * other.
 */
export function whereWithout(filters: Filter[], field: FieldKey): string {
  return filtersToSql(filters.filter((f) => f.field !== field)) ?? 'TRUE'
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
  const spec = fieldSpec(filter.field)
  const value =
    filter.operator === 'between' || filter.operator === 'notBetween'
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
    const value = f.operator === 'between' || f.operator === 'notBetween' ? `${f.value},${f.value2 ?? ''}` : f.value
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

  for (const [i, raw] of p.getAll('f').entries()) {
    // Split on the first two colons so a value may itself contain colons.
    const parts = raw.split(':')
    // A model feature's key has a colon of its own: feat:DistSGK.
    if (parts[0] === 'feat' && parts.length >= 4) parts.splice(0, 2, `feat:${parts[1]}`)
    if (parts.length < 3) continue

    // noUncheckedIndexedAccess: a short array destructure may yield undefined.
    const [field, operator, ...rest] = parts
    if (!field || !operator) continue
    if (!isFieldKey(field)) continue

    const spec = fieldSpec(field)
    if (!(spec.operators as readonly string[]).includes(operator)) continue

    let value = rest.join(':')
    // Lists are joined with a bar; a comma list on a closed-list field still loads.
    if (operator === 'anyOf' && !value.includes(LIST_SEP) && field !== 'team' && field !== 'player') {
      value = value.split(',').map((v) => v.trim()).filter(Boolean).join(LIST_SEP)
    }
    // Only a range has two values.
    let a = value
    let b: string | undefined
    if (operator === 'between' || operator === 'notBetween') {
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
      conjunction: conjunction[i] === 'OR' ? 'OR' : 'AND',
    })
  }

  return filters
}

/* --- One filter per field (the panel keeps at most one) -------------------- */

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

/** The value half of a chip, in words: "0 to 16 m", "Head, Left Foot". */
export function chipValue(filter: Filter): string {
  const spec: FieldSpec = fieldSpec(filter.field)
  const unit = spec.unit ? ` ${spec.unit}` : ''
  const v = displayValue(filter.value)
  switch (filter.operator) {
    case 'is':
      return filter.value === 'true' ? 'Yes' : 'No'
    case 'between':
    case 'notBetween': {
      const [lo, hi] = rangeBounds(filter)
      const not = filter.operator === 'notBetween'
      const h = displayValue(filter.value2 ?? '')
      if (lo !== null && hi === null) return not ? `under ${v}${unit}` : `at least ${v}${unit}`
      if (lo === null && hi !== null) return not ? `over ${h}${unit}` : `at most ${h}${unit}`
      return `${not ? 'not ' : ''}${v} to ${h}${unit}`
    }
    case '>=':
      return `at least ${v}${unit}`
    case '<=':
      return `at most ${v}${unit}`
    case '>':
      return `${(spec.words?.[1] ?? 'over').toLowerCase()} ${v}${unit}`
    case '<':
      return `${(spec.words?.[0] ?? 'under').toLowerCase()} ${v}${unit}`
    case 'contains':
      return `contains "${filter.value}"`
    case 'anyOf':
      return splitList(filter.value).map((x) => shownValue(filter.field, x)).join(', ')
    case 'noneOf':
      return `not ${splitList(filter.value).map((x) => shownValue(filter.field, x)).join(', ')}`
    case '!=':
      return `not ${v}${unit}`
    default:
      return `${v}${unit}`
  }
}

/**
 * The "Add filter" sheet: the shot's own fields, then every model feature in
 * its group. Fields with their own section in the panel are left out.
 */
export function pickerGroups(skip: FieldKey[]): { group: FieldGroup; fields: FieldKey[] }[] {
  const base = (group: FieldGroup) =>
    (Object.keys(FIELDS) as BaseKey[]).filter((k) => (FIELDS[k] as FieldSpec).group === group && !skip.includes(k))
  return [
    { group: 'Shot', fields: base('Shot') },
    { group: 'xG', fields: base('xG') },
    ...GROUP_ORDER.map((gid) => ({ group: gid as FieldGroup, fields: GROUPS[gid].features.map(featureField) })),
  ]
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

/** Remove one value from a field, leaving the rest, whether picked or left out. */
export function removeValue(filters: Filter[], field: FieldKey, value: string): Filter[] {
  const f = filterOnField(filters, field)
  if (f?.operator === 'noneOf') {
    const rest = splitList(f.value).filter((v) => v !== value)
    return setFieldFilter(filters, field, rest.length ? { operator: 'noneOf', value: rest.join(LIST_SEP) } : null)
  }
  return setValues(
    filters,
    field,
    valuesOnField(filters, field).filter((v) => v !== value),
  )
}

/**
 * Which of a field's values are ticked. No filter, or one with nothing in
 * it yet, ticks nothing: every value is in until some are picked.
 */
export function tickedValues(filters: Filter[], field: FieldKey, all: string[]): string[] {
  const f = filterOnField(filters, field)
  if (!f || !f.value.trim()) return []
  if (f.operator === 'noneOf') {
    const out = new Set(splitList(f.value))
    return all.filter((v) => !out.has(v))
  }
  if (f.operator === 'anyOf') return splitList(f.value)
  if (f.operator === '=') return [f.value.trim()]
  return all
}

/**
 * Set which values are ticked. Fewer ticked than not keeps the ticked ones
 * ("Goal, Saved"); more ticked keeps the ones left out ("not Goal"), so a
 * link stays short and reads the way it was meant. All ticked, or none, is
 * no filter; `keepRow` leaves an empty one so its row stays in the panel.
 */
export function setTicked(
  filters: Filter[],
  field: FieldKey,
  ticked: string[],
  all: string[],
  keepRow: boolean,
): Filter[] {
  const on = new Set(ticked)
  const off = all.filter((v) => !on.has(v))
  if (!ticked.length || !off.length) return setFieldFilter(filters, field, keepRow ? { operator: 'anyOf', value: '' } : null)
  if (ticked.length <= off.length) return setFieldFilter(filters, field, { operator: 'anyOf', value: [...on].join(LIST_SEP) })
  return setFieldFilter(filters, field, { operator: 'noneOf', value: off.join(LIST_SEP) })
}

/** An empty filter on a field, so it gets a row in the panel to fill in. */
export function blankFilter(field: FieldKey): Omit<Filter, 'id' | 'field' | 'conjunction'> {
  const kind = fieldSpec(field).kind
  if (kind === 'text') return { operator: 'anyOf', value: '' }
  if (kind === 'boolean') return { operator: 'is', value: '' }
  return { operator: 'between', value: '', value2: '' }
}

/** How many pills the filters make, for the badge on the filter button. */
export function pillCount(filters: Filter[]): number {
  return filters.reduce((n, f) => {
    if (!filterToSql(f)) return n
    return n + (f.operator === 'anyOf' || f.operator === 'noneOf' ? splitList(f.value).length : 1)
  }, 0)
}

/* --- Filtering by one shot's value --------------------------------------- */

/**
 * A click on a number filters to a narrow band around it, two decimal
 * places wide, so a value worked out in the browser and the same value
 * worked out by DuckDB still match.
 */
export function clickRange(value: string): [string, string] {
  const n = Number(value)
  if (!Number.isFinite(n) || Number.isInteger(n)) return [value, value]
  return [String(Math.floor(n * 100) / 100), String(Math.ceil(n * 100) / 100)]
}

/** The field and this shot's value for a model feature, or null when it has none. */
export function featureFilter(f: Feature, row: Record<string, unknown>): { field: FieldKey; value: string } | null {
  const field = featureField(f)
  const x = typeof row.x === 'number' ? row.x : null
  const y = typeof row.y === 'number' ? row.y : null
  let raw: unknown
  switch (field) {
    case 'bodyPart':
      raw = row.body_part
      break
    case 'playPattern':
      raw = row.play_pattern
      break
    case 'underPressure':
      raw = row.under_pressure ?? false
      break
    case 'minute':
      raw = row.minute
      break
    case 'x':
      raw = x
      break
    case 'y':
      raw = y
      break
    case 'distanceToGoal':
      raw = x != null && y != null ? Math.hypot(120 - x, 40 - y) : null
      break
    default: {
      const key = f.column ?? f.name
      raw = row[key]
      if (raw == null && f.derive && x != null && y != null) raw = f.derive(x, y)
    }
  }
  if (raw == null || raw === '') return null
  if (typeof raw === 'number' && !Number.isFinite(raw)) return null
  if (typeof raw === 'number' && fieldSpec(field).unit === 'm') raw *= YARD
  return { field, value: String(raw) }
}

/* --- Sensible limits for number boxes ------------------------------------ */

/** Fields whose meaning fixes their range, whatever the data holds. */
const KNOWN_LIMITS: Partial<Record<FieldKey, { min: number; max: number; step: number }>> = {
  xG: { min: 0, max: 1, step: 0.01 },
  'feat:goal_blocked': { min: 0, max: 1, step: 0.01 },
  x: { min: 0, max: 110, step: 1 },
  y: { min: 0, max: 74, step: 1 },
}

/**
 * The lowest, highest and step for a number box. A field whose meaning fixes
 * its range (xG, a share, the pitch) uses that. Angles run from 0 to 180 or
 * 360 degrees in steps of 1. Counts step by 1. Anything else takes its range
 * from the data, rounded out, with a step to suit its size.
 */
export function numberLimits(
  key: FieldKey,
  range?: [number, number, boolean?],
): { min?: number; max?: number; step: number } {
  const known = KNOWN_LIMITS[key]
  if (known) return known
  const spec = fieldSpec(key)
  const [lo, hi, whole] = range ?? []
  if (spec.unit === '°') return { min: Math.min(0, lo ?? 0), max: hi != null && hi > 180 ? 360 : 180, step: 1 }
  if (lo == null || hi == null) return { step: whole ? 1 : 0.1 }
  if (whole) return { min: lo, max: hi, step: 1 }
  const span = hi - lo
  const step = span <= 1 ? 0.01 : span <= 10 ? 0.1 : spec.unit === 'm' ? 0.5 : 1
  const down = (v: number) => Math.floor(v / step) * step
  const up = (v: number) => Math.ceil(v / step) * step
  const tidy = (v: number) => Number(v.toFixed(2))
  return { min: tidy(down(lo)), max: tidy(up(hi)), step }
}

/** Whether the map is filtered on exactly this value of a shot. */
export function isOnShotValue(filters: Filter[], field: FieldKey, value: string): boolean {
  if (isListField(field)) return valuesOnField(filters, field).includes(value)
  const f = filterOnField(filters, field)
  if (!f) return false
  if (fieldSpec(field).kind === 'boolean') return f.operator === 'is' && f.value === value
  const [lo, hi] = clickRange(value)
  return f.operator === 'between' && f.value === lo && f.value2 === hi
}
