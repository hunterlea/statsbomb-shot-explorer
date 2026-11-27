/**
 * The questions we ask.
 *
 * One function per question. Each returns plain SQL against the view names in
 * db/duck.ts — `shots`, `freeze_frames`, `matches`.
 *
 * The same SQL runs in R. See ask.R in the parent folder for equivalents.
 */

import { query } from './db/duck'
import {
  groupCountSchema,
  matchSchema,
  playerSchema,
  shotSchema,
  parseRow,
} from './types'
import type { GroupCount, Match, Player, Shot } from './types'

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

/** Shots matching the filters, for the plot. */
export async function shotsWhere(where: string, limit = 20000): Promise<Shot[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT s.shot_id, s.match_id, s.period, s.minute, s.team, s.player_name,
            s.shot_type, s.body_part, s.outcome, s.goal, s.statsbomb_xg,
            s.x, s.y, s.has_freeze_frame,
            s.player_name_GK AS goalkeeper_name
     FROM shots s
     JOIN matches m USING (match_id)
     WHERE ${where}
     LIMIT ${Number(limit)}`,
  )
  return rows
    .map((r) => parseRow(shotSchema, r))
    .filter((s): s is Shot => s !== undefined)
}

/**
 * Every distinct value of a filterable text column, for the dropdowns.
 *
 * Body part, shot type and outcome are short closed lists, so a dropdown is
 * better than free text: no typos, and he sees what is available.
 */
export async function distinctValues(
  column: 'body_part' | 'shot_type' | 'outcome' | 'play_pattern',
): Promise<string[]> {
  const rows = await query<{ value: string | null }>(
    `SELECT DISTINCT ${column} AS value FROM shots
     WHERE ${column} IS NOT NULL
     ORDER BY value`,
  )
  return rows.map((r) => r.value).filter((v): v is string => v !== null)
}

/** Every match, for the coverage table. */
export async function matches(): Promise<Match[]> {
  const rows = await query<Record<string, unknown>>('SELECT * FROM matches')
  return rows
    .map((r) => parseRow(matchSchema, r))
    .filter((m): m is Match => m !== undefined)
}

/**
 * The players visible in one shot's freeze frame.
 *
 * This is the query his pipeline cannot easily do. The freeze frames are
 * already one row per player, so counting defenders near the shooter is a
 * filter rather than a loop. 1 metre is about 1.1 units in StatsBomb's
 * 120x80 yard pitch.
 */
export async function playersInShot(shotId: string): Promise<Player[]> {
  const rows = await query<Record<string, unknown>>(
    `SELECT * FROM freeze_frames WHERE shot_id = ${sqlText(shotId)}`,
  )
  return rows
    .map((r) => parseRow(playerSchema, r))
    .filter((p): p is Player => p !== undefined)
}

/**
 * Count the defenders near each shooter.
 *
 * withinMetres can be any distance worth trying — that is the point of it
 * being a parameter rather than a constant.
 */
export async function defenderCounts(withinMetres = 1) {
  const units = (withinMetres * 1.09361).toFixed(3)
  return query<{ within_1m: number; shots: number; mean_xg: number | null }>(`
    SELECT n_defenders AS within_1m,
           COUNT(*)     AS shots,
           AVG(s.statsbomb_xg) AS mean_xg
    FROM (
      SELECT f.shot_id,
             COUNT(*) FILTER (
               WHERE f.is_defender
                 AND sqrt(pow(f.x - f.shot_x, 2) + pow(f.y - f.shot_y, 2)) <= ${units}
             ) AS n_defenders
      FROM freeze_frames f
      JOIN shots s USING (shot_id)
      GROUP BY f.shot_id
    )
    GROUP BY n_defenders ORDER BY n_defenders
  `)
}