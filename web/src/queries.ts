/**
 * The questions we ask.
 *
 * One function per question. Each returns plain SQL against the view names in
 * db/duck.ts — `shots`, `freeze_frames`, `matches`.
 *
 * The same SQL runs in R. See ask.R in the parent folder for equivalents.
 */

import { hasPredictions, query } from './db/duck'
import { groupCountSchema, playerSchema, shotSchema, parseRow } from './types'
import type { GroupCount, Player, Shot } from './types'

/**
 * Nicer names for the competitions StatsBomb labels awkwardly.
 *
 * Only for display. The real value is always what gets used in the query, so
 * renaming can never change which rows come back.
 */
export const PRETTY_NAMES: Record<string, string> = {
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

/**
 * Turn a value into something safe to put inside a SQL string literal.
 *
 * Single quotes are doubled, which is how SQL escapes them. A filter value can
 * therefore never break out of the literal and change the query's meaning.
 */
export function sqlText(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

/** Every competition we have matches for, with how many. */
export async function competitions(): Promise<GroupCount[]> {
  const rows = await query<Record<string, unknown>>(`
    SELECT competition_name AS label,
           CAST(COUNT(*) AS DOUBLE) AS shots,
           CAST(0 AS DOUBLE)         AS goals,
           CAST(NULL AS DOUBLE)     AS mean_xg
    FROM matches
    GROUP BY competition_name
    ORDER BY competition_name
  `)
  return rows
    .map((r) => parseRow(groupCountSchema, r))
    .filter((g): g is GroupCount => g !== undefined)
}

/**
 * Totals for the header.
 *
 * Asked of DuckDB directly rather than counted in JavaScript. Doing it in JS
 * meant counting whatever rows the plot happened to have, so a LIMIT silently
 * produced nonsense like "5,000 shots, 5,000 goals".
 */
export async function totals(where: string): Promise<{
  shots: number
  goals: number
  conversion: number
  meanXg: number | null
}> {
  const rows = await query<Record<string, number | null>>(`
    SELECT CAST(COUNT(*) AS DOUBLE)  AS shots,
           CAST(SUM(goal) AS DOUBLE) AS goals,
           AVG(statsbomb_xg)         AS mean_xg
    FROM shots s
    JOIN matches m USING (match_id)
    WHERE ${where}
  `)
  const row = rows[0] ?? { shots: 0, goals: 0, mean_xg: null }
  const shots = row.shots ?? 0
  return {
    shots,
    goals: row.goals ?? 0,
    conversion: shots ? ((row.goals ?? 0) / shots) * 100 : 0,
    meanXg: row.mean_xg ?? null,
  }
}

/** One dot on the pitch: just enough to draw it and find it again. */
export type PlotShot = { shot_id: string; x: number; y: number; goal: number }

/**
 * Shots matching the filters, for the plot.
 *
 * Ordered by a hash of the id rather than file order, so when the limit cuts
 * in, what is plotted is a stable mixed sample instead of the first
 * competitions in the file.
 */
export async function shotsWhere(where: string, limit = 20000): Promise<PlotShot[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT CAST(s.shot_id AS VARCHAR) AS shot_id, s.x, s.y, s.goal
     FROM shots s
     JOIN matches m USING (match_id)
     WHERE (${where}) AND s.x IS NOT NULL AND s.y IS NOT NULL
     ORDER BY hash(s.shot_id)
     LIMIT ${Number(limit)}`,
  )
  return rows.filter(
    (r): r is PlotShot =>
      typeof r.shot_id === 'string' && typeof r.x === 'number' && typeof r.y === 'number',
  )
}

/**
 * Everything known about one shot: the typed core the sheet relies on, plus
 * the whole row, so every measure column on shots.parquet (and any added by a
 * later rebuild) is there to look up by name.
 */
export async function shotDetail(
  shotId: string,
): Promise<{ shot: Shot; row: Record<string, unknown> } | null> {
  const rows = await query<Record<string, unknown>>(
    `SELECT s.* REPLACE (CAST(s.shot_id AS VARCHAR) AS shot_id),
            s.player_name_GK AS goalkeeper_name,
            m.competition_name, m.season_name
     FROM shots s
     JOIN matches m USING (match_id)
     WHERE CAST(s.shot_id AS VARCHAR) = ${sqlText(shotId)}
     LIMIT 1`,
  )
  const row = rows[0]
  if (!row) return null
  const shot = parseRow(shotSchema, row)
  return shot ? { shot, row } : null
}

/** This shot's row of predictions.parquet, or null if it has none. */
export async function predictionFor(shotId: string): Promise<Record<string, unknown> | null> {
  if (!hasPredictions) return null
  const rows = await query<Record<string, unknown>>(
    `SELECT * REPLACE (CAST(shot_id AS VARCHAR) AS shot_id)
     FROM predictions WHERE CAST(shot_id AS VARCHAR) = ${sqlText(shotId)} LIMIT 1`,
  )
  return rows[0] ?? null
}

/** Every season we have matches for, newest first. */
export async function seasons(): Promise<string[]> {
  const rows = await query<{ value: string | null }>(
    `SELECT DISTINCT season_name AS value FROM matches
     WHERE season_name IS NOT NULL ORDER BY value DESC`,
  )
  return rows.map((r) => r.value).filter((v): v is string => v !== null)
}

/**
 * Every distinct value of a filterable text column, for the dropdowns.
 *
 * Body part, shot type and outcome are short closed lists, so a dropdown is
 * better than free text: no typos, and the available values are visible.
 */
export async function distinctValues(
  column: 'body_part' | 'shot_type' | 'outcome' | 'play_pattern' | 'excluded_reason',
): Promise<string[]> {
  const rows = await query<{ value: string | null }>(
    `SELECT DISTINCT ${column} AS value FROM shots
     WHERE ${column} IS NOT NULL
     ORDER BY value`,
  )
  return rows.map((r) => r.value).filter((v): v is string => v !== null)
}

/**
 * The players visible in one shot's freeze frame.
 *
 * The freeze frames are already one row per player, so this is a plain
 * filter. The shooter is not in the frame; their position is the shot's.
 */
export async function playersInShot(shotId: string): Promise<Player[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT * REPLACE (CAST(shot_id AS VARCHAR) AS shot_id)
     FROM freeze_frames WHERE CAST(shot_id AS VARCHAR) = ${sqlText(shotId)}`,
  )
  return rows
    .map((r) => parseRow(playerSchema, r))
    .filter((p): p is Player => p !== undefined)
}

export type Suggestion = { kind: 'Player' | 'Team' | 'Competition'; value: string; shots: number }

/**
 * Names that match what is typed in the search box: players, teams and
 * competitions. The exact name first, so "liverpool" offers Liverpool before
 * Liverpool WFC, then names starting with the text, then the most shots.
 */
export async function searchSuggestions(text: string, limit = 8): Promise<Suggestion[]> {
  const q = text.trim()
  if (!q) return []
  const like = sqlText(`%${q}%`)
  const prefix = sqlText(`${q}%`)
  const rows = await query<{ kind: string; value: string; shots: number }>(
    `WITH named AS (
       SELECT 'Player' AS kind, s.player_name AS value FROM shots s WHERE s.player_name ILIKE ${like}
       UNION ALL
       SELECT 'Team', s.team FROM shots s WHERE s.team ILIKE ${like}
       UNION ALL
       SELECT 'Competition', m.competition_name FROM shots s JOIN matches m USING (match_id)
       WHERE m.competition_name ILIKE ${like}
     )
     SELECT kind, value, CAST(COUNT(*) AS DOUBLE) AS shots
     FROM named WHERE value IS NOT NULL
     GROUP BY kind, value
     ORDER BY (lower(value) = lower(${sqlText(q)})) DESC, (value ILIKE ${prefix}) DESC, shots DESC, value
     LIMIT ${Number(limit)}`,
  )
  return rows.map((r) => ({ kind: r.kind as Suggestion['kind'], value: r.value, shots: Number(r.shots) }))
}

/** One row of the "shots here" list. */
export type ShotSummary = {
  shot_id: string
  player_name: string
  team: string
  minute: number
  outcome: string
  statsbomb_xg: number | null
  goal: number
}

/** Who took each of these shots, and how it went, in the order given. */
export async function shotSummaries(ids: string[]): Promise<ShotSummary[]> {
  if (!ids.length) return []
  const rows = await query<Record<string, unknown>>(
    `SELECT CAST(shot_id AS VARCHAR) AS shot_id, player_name, team, minute, outcome, statsbomb_xg, goal
     FROM shots WHERE CAST(shot_id AS VARCHAR) IN (${ids.map(sqlText).join(', ')})`,
  )
  const byId = new Map(rows.map((r) => [String(r.shot_id), r]))
  return ids.flatMap((id) => {
    const r = byId.get(id)
    if (!r) return []
    return [
      {
        shot_id: id,
        player_name: String(r.player_name ?? ''),
        team: String(r.team ?? ''),
        minute: Number(r.minute ?? 0),
        outcome: String(r.outcome ?? ''),
        statsbomb_xg: typeof r.statsbomb_xg === 'number' ? r.statsbomb_xg : null,
        goal: Number(r.goal ?? 0),
      },
    ]
  })
}

/** The column names on shots.parquet, so filters on missing columns are hidden. */
export async function shotColumns(): Promise<Set<string>> {
  const rows = await query<{ column_name: string }>(`SELECT column_name FROM (DESCRIBE shots)`)
  return new Set(rows.map((r) => r.column_name))
}

/**
 * Every value of each list field, for the checklists. Columns come from the
 * filter whitelist, never from input.
 */
export async function valuesFor(columns: Record<string, string>): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {}
  await Promise.all(
    Object.entries(columns).map(async ([key, column]) => {
      const rows = await query<{ value: string | null }>(
        `SELECT DISTINCT CAST(${column} AS VARCHAR) AS value
         FROM shots s JOIN matches m USING (match_id)
         WHERE ${column} IS NOT NULL ORDER BY value`,
      )
      out[key] = rows.map((r) => r.value).filter((v): v is string => v !== null)
    }),
  )
  return out
}

/** The lowest and highest value of each number field, for the range hints. */
export async function rangesFor(columns: Record<string, string>): Promise<Record<string, [number, number, boolean]>> {
  const keys = Object.keys(columns)
  if (!keys.length) return {}
  // Lowest, highest, and whether every value is a whole number (a count).
  const sql = keys
    .map(
      (k, i) =>
        `CAST(MIN(${columns[k]}) AS DOUBLE) AS lo${i}, CAST(MAX(${columns[k]}) AS DOUBLE) AS hi${i}, ` +
        `CAST(BOOL_AND(CAST(${columns[k]} AS DOUBLE) = ROUND(CAST(${columns[k]} AS DOUBLE))) AS INTEGER) AS int${i}`,
    )
    .join(', ')
  const rows = await query<Record<string, number | null>>(`SELECT ${sql} FROM shots s JOIN matches m USING (match_id)`)
  const row = rows[0] ?? {}
  const out: Record<string, [number, number, boolean]> = {}
  keys.forEach((k, i) => {
    const lo = row[`lo${i}`]
    const hi = row[`hi${i}`]
    if (typeof lo === 'number' && typeof hi === 'number') out[k] = [lo, hi, row[`int${i}`] === 1]
  })
  return out
}
