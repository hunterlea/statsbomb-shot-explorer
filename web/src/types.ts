/**
 * What the queries return.
 *
 * This file is the map of the data. If a query below returns something not
 * described here, that is a bug — and because these types are checked at
 * runtime, you find out at the query rather than three components later.
 */

import { z } from 'zod'

/** A single shot. */
export const shotSchema = z.object({
  shot_id: z.string(),
  match_id: z.number(),
  period: z.number(),
  minute: z.number(),
  team: z.string(),
  player_name: z.string(),
  shot_type: z.string(),
  body_part: z.string(),
  outcome: z.string(),
  goal: z.number(),
  statsbomb_xg: z.number().nullable(),
  x: z.number().nullable(),
  y: z.number().nullable(),
  has_freeze_frame: z.boolean(),
  // Where the ball ended (StatsBomb's shot.end_location). end_z, the height
  // in yards, only exists for shots that reached the goal or the keeper.
  // ball_speed is derived in build.R, in yards per second. All optional, so
  // tables built before they were added still load.
  end_x: z.number().nullable().optional(),
  end_y: z.number().nullable().optional(),
  end_z: z.number().nullable().optional(),
  ball_speed: z.number().nullable().optional(),
  // The goalkeeper's name, from player_name_GK on shots.parquet.
  goalkeeper_name: z.string().nullable().optional(),
  play_pattern: z.string().nullable().optional(),
  // From the matches table, joined in for the sheet.
  competition_name: z.string().nullable().optional(),
  season_name: z.string().nullable().optional(),
})

export type Shot = z.infer<typeof shotSchema>

/** One player, at the moment one shot was taken. */
export const playerSchema = z.object({
  shot_id: z.string(),
  match_id: z.number(),
  player_name: z.string(),
  position: z.string(),
  teammate: z.boolean(),
  is_defender: z.boolean(),
  x: z.number(),
  y: z.number(),
  shot_x: z.number(),
  shot_y: z.number(),
})

export type Player = z.infer<typeof playerSchema>

/** A match, with the details we filter on. */
export const matchSchema = z.object({
  match_id: z.number(),
  match_date: z.string(),
  competition_name: z.string(),
  country_name: z.string(),
  season_name: z.string(),
  season_start: z.number(),
  competition_gender: z.string(),
  competition_youth: z.boolean(),
  has_360: z.boolean(),
})

export type Match = z.infer<typeof matchSchema>

/** How many shots sit in each group. */
export const groupCountSchema = z.object({
  label: z.string(),
  shots: z.number(),
  goals: z.number(),
  mean_xg: z.number().nullable(),
})

export type GroupCount = z.infer<typeof groupCountSchema>

/** Turn a DuckDB row into a typed one, or undefined if it does not fit. */
export function parseRow<T>(
  schema: z.ZodType<T>,
  row: Record<string, unknown>,
): T | undefined {
  const result = schema.safeParse(row)
  if (!result.success) {
    console.warn('Row validation failed:', {
      errors: result.error.format(),
      row,
    })
    return undefined
  }
  return result.data
}