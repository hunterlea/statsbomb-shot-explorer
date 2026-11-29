/**
 * The model features and the five comparison models.
 *
 * Four groups that do not overlap, and five models built by adding groups:
 *
 *   S  Standard shot features             5   no freeze frame
 *   C  Event context features            22   no freeze frame
 *   F  Core freeze-frame features         7   freeze frame
 *   X  Additional freeze-frame features  20   freeze frame
 *
 *   M1 S   M2 S+F   M3 S+C   M4 S+C+F   M5 S+C+F+X
 *
 * A feature's value for one shot is read from the shot's row by name. Where
 * shots.parquet calls a column something else (StatsBomb's raw names), an
 * alias says so. A few features are pure geometry of the shot location: when
 * the row has no value for them they are worked out here. Anything else that
 * is missing shows as "not in the data yet", and picks itself up once
 * shots.parquet carries a column of that name.
 */

export type GroupId = 'S' | 'C' | 'F' | 'X'
export type ModelId = 'M1' | 'M2' | 'M3' | 'M4' | 'M5'

export type FreezeLayer = 'pressure' | 'nearest' | 'lane' | 'shadow' | 'support' | 'keeper'

export type Feature = {
  name: string
  description: string
  /** A different column name on shots.parquet, if it has one. */
  column?: string
  /** Worked out from the shot's x and y rather than read. */
  derive?: (x: number, y: number) => number
  /** Format a number to this many decimal places. */
  digits?: number
  unit?: string
  /** The freeze-frame drawing this feature has, if any. */
  layer?: FreezeLayer
}

export type Group = {
  id: GroupId
  label: string
  colour: string
  usesFreezeFrame: boolean
  features: Feature[]
}

export type Model = {
  id: ModelId
  name: string
  groups: GroupId[]
}

/** StatsBombR's direction to goal: 0 to 180 degrees, 90 is straight on. */
function angleToGoal(x: number, y: number): number {
  const d = Math.hypot(120 - x, 40 - y)
  if (!d) return 90
  const a = y <= 40 ? Math.asin((120 - x) / d) : Math.PI / 2 + Math.acos((120 - x) / d)
  return (a * 180) / Math.PI
}

/** The opening angle between the posts (y = 36 and 44), in degrees. */
function shotAngle(x: number, y: number): number {
  const dx = 120 - x
  const a = Math.atan2(8 * dx, dx * dx + (y - 40) ** 2 - 16)
  return ((a < 0 ? a + Math.PI : a) * 180) / Math.PI
}

export const GROUPS: Record<GroupId, Group> = {
  S: {
    id: 'S',
    label: 'S Standard',
    colour: 'var(--color-ink)',
    usesFreezeFrame: false,
    features: [
      {
        name: 'DistToGoal',
        description: 'Straight-line distance from the shot to the centre of the goal.',
        derive: (x, y) => Math.hypot(120 - x, 40 - y),
        digits: 1,
        unit: 'yd',
      },
      {
        name: 'shot_angle',
        description: 'Opening angle between the two posts as seen from the shot.',
        derive: shotAngle,
        digits: 1,
        unit: '°',
      },
      {
        name: 'shot.body_part.name',
        description: 'Body part used: left foot, right foot, head, other.',
        column: 'body_part',
      },
      {
        name: 'assist_type',
        description: 'What set the shot up: none, pass, cross, set piece, through ball.',
      },
      {
        name: 'play_pattern.name',
        description: 'How the possession started.',
        column: 'play_pattern',
      },
    ],
  },
  C: {
    id: 'C',
    label: 'C Event context',
    colour: '#6fae84',
    usesFreezeFrame: false,
    features: [
      { name: 'shot.first_time', description: 'Hit first time, without a touch to control.' },
      { name: 'shot.technique.name', description: 'Technique, such as volley or lob.', column: 'technique' },
      { name: 'shot.aerial_won', description: 'The shot came from winning an aerial duel.' },
      { name: 'shot.one_on_one', description: 'The shooter was one-on-one with the keeper.' },
      { name: 'shot.open_goal', description: 'The shot was at an open goal.' },
      { name: 'under_pressure', description: 'StatsBomb tagged the shooter as under pressure.' },
      { name: 'minute', description: 'Match minute of the shot.' },
      {
        name: 'location.x',
        description: 'Shot x position (0 to 120, goal at 120).',
        derive: (x) => x,
        digits: 1,
      },
      {
        name: 'location.y',
        description: 'Shot y position (0 to 80, goal centre at 40).',
        derive: (_x, y) => y,
        digits: 1,
      },
      { name: 'player_position', description: "Shooter's role: defender, midfielder or attacker." },
      { name: 'is_home', description: 'The shooting team is the home team.' },
      { name: 'goal_diff', description: "Shooting team's goals minus the opponent's at the time." },
      { name: 'time_on_pitch', description: 'Minutes the shooter had been on the pitch.' },
      { name: 'weak_foot', description: "Shot with the shooter's non-dominant foot." },
      { name: 'shot.follows_dribble', description: 'The shot came straight after a dribble.' },
      {
        name: 'AngleToGoal',
        description: 'Direction from the shot to the centre of the goal, 90 is straight on.',
        derive: angleToGoal,
        digits: 1,
        unit: '°',
      },
      { name: 'period', description: 'Match period.' },
      { name: 'poss_time', description: 'Seconds from the start of the possession to the shot.', digits: 1 },
      { name: 'kp_length', description: 'Length of the key pass (0 if none).', digits: 1 },
      { name: 'kp_height', description: 'Height of the key pass: ground, low, high or none.' },
      { name: 'kp_angle', description: 'Angle of the key pass (0 if none).', digits: 2 },
      { name: 'is_rebound', description: 'The same team shot in the previous 3 seconds.' },
    ],
  },
  F: {
    id: 'F',
    label: 'F Core freeze frame',
    colour: 'var(--color-yellow)',
    usesFreezeFrame: true,
    features: [
      { name: 'DistToKeeper', description: 'How far the keeper is from the centre of the goal.', digits: 1, unit: 'yd' },
      {
        name: 'gk_in_triangle',
        description: 'The keeper is inside the triangle from the shot to the posts.',
        layer: 'lane',
      },
      { name: 'DistSGK', description: 'Distance from the shooter to the keeper.', digits: 1, unit: 'yd', layer: 'keeper' },
      {
        name: 'AngleDeviation',
        description: 'How far the keeper is off the line from the shot to goal.',
        digits: 1,
        unit: '°',
      },
      {
        name: 'DefendersInCone',
        description: 'Outfield opponents ahead of the shooter inside the shooting triangle.',
        layer: 'lane',
      },
      {
        name: 'n_within_1m',
        description: 'Opponents, keeper included, within 1.1 yards of the shooter.',
        layer: 'pressure',
      },
      {
        name: 'distance.ToD1.360',
        description: 'Distance to the nearest outfield opponent in any direction.',
        digits: 1,
        unit: 'yd',
        layer: 'nearest',
      },
    ],
  },
  X: {
    id: 'X',
    label: 'X Extra freeze frame',
    colour: '#e08a00',
    usesFreezeFrame: true,
    features: [
      { name: 'density', description: 'Sum of 1 / distance for every outfield opponent ahead.', digits: 2 },
      { name: 'density.incone', description: 'Density, for opponents inside the shooting triangle only.', digits: 2 },
      { name: 'InCone.GK', description: 'Players in the strip between the shooter and the keeper.' },
      {
        name: 'distance.ToD1',
        description: 'Nearest outfield opponent ahead; negative if behind; 30 if none.',
        digits: 1,
      },
      {
        name: 'distance.ToD2.360',
        description: 'Second nearest outfield opponent in any direction.',
        digits: 1,
        unit: 'yd',
        layer: 'nearest',
      },
      { name: 'AttackersBehindBall', description: "Shooter's teammates closer to goal than the shooter." },
      { name: 'DefendersBehindBall', description: 'Outfield opponents closer to goal than the shooter.' },
      { name: 'DefArea', description: 'Area of the box around the defenders (1000 if none).', digits: 1 },
      { name: 'd1_magnitude', description: 'How far the nearest defender is, ahead or behind.', digits: 1 },
      { name: 'd1_goalside', description: 'The nearest defender is ahead of the shooter.' },
      { name: 'AngleToKeeper', description: "Keeper's direction from the centre of the goal.", digits: 1, unit: '°' },
      { name: 'location.x.GK', description: "Keeper's x position.", column: 'location_x_GK', digits: 1 },
      { name: 'location.y.GK', description: "Keeper's y position.", column: 'location_y_GK', digits: 1 },
      { name: 'distance.ToD2', description: 'As distance.ToD1, for the second nearest opponent.', digits: 1 },
      { name: 'n_within_2m', description: 'Opponents within 2.2 yards.', layer: 'pressure' },
      { name: 'n_within_3m', description: 'Opponents within 3.3 yards.', layer: 'pressure' },
      {
        name: 'pressure_gauss',
        description: 'Each opponent adds exp(-d² / 4.5), so close ones count most.',
        digits: 2,
        layer: 'pressure',
      },
      {
        name: 'goal_blocked',
        description: 'Share of the goal covered by the shadows of opponents ahead.',
        digits: 2,
        layer: 'shadow',
      },
      { name: 'teammates_in_box', description: "Shooter's teammates in the penalty box.", layer: 'support' },
      { name: 'teammates_within_3m', description: 'Teammates within 3.3 yards of the shooter.', layer: 'support' },
    ],
  },
}

export const GROUP_ORDER: GroupId[] = ['S', 'C', 'F', 'X']

export const MODELS: Record<ModelId, Model> = {
  M1: { id: 'M1', name: 'Standard', groups: ['S'] },
  M2: { id: 'M2', name: 'Standard + freeze frame', groups: ['S', 'F'] },
  M3: { id: 'M3', name: 'Standard + context', groups: ['S', 'C'] },
  M4: { id: 'M4', name: 'Standard + context + freeze frame', groups: ['S', 'C', 'F'] },
  M5: { id: 'M5', name: 'Full', groups: ['S', 'C', 'F', 'X'] },
}

export const MODEL_ORDER: ModelId[] = ['M1', 'M2', 'M3', 'M4', 'M5']

export function usesFreezeFrame(model: Model): boolean {
  return model.groups.some((g) => GROUPS[g].usesFreezeFrame)
}

export function featureCount(model: Model): number {
  return model.groups.reduce((n, g) => n + GROUPS[g].features.length, 0)
}

/**
 * One row of predictions.parquet: one shot in the modelling set, with each
 * model's xG as a logistic regression and as XGBoost, plus an out-of-fold
 * XGBoost M5 value for training shots.
 */
export type Prediction = Record<string, unknown> & { set?: string | null }

export type ModelXg = {
  /** The headline value: XGBoost, or out-of-fold XGBoost for M5. */
  value: number | null
  logistic: number | null
  /** The headline value came from a model that saw this shot in training. */
  inSample: boolean
  /** The headline value is M5's out-of-fold prediction. */
  outOfFold: boolean
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/**
 * One model's xG for one shot, from its predictions row.
 *
 * XGBoost is the headline. On a training shot its value is in-sample, so for
 * M5 the out-of-fold value is used instead, and the other models are marked
 * in-sample. Null everywhere when the shot has no predictions (not in the
 * modelling set, or the predictions have not been loaded).
 */
export function modelXg(model: ModelId, pred: Prediction | null): ModelXg {
  const n = model.slice(1)
  const xgb = num(pred?.[`xg_m${n}_xgb`])
  const logistic = num(pred?.[`xg_m${n}_logit`])
  const train = pred?.set === 'train'
  if (model === 'M5' && train) {
    const oof = num(pred?.xg_m5_xgb_oof)
    if (oof != null) return { value: oof, logistic, inSample: false, outOfFold: true }
  }
  return { value: xgb, logistic, inSample: train && xgb != null, outOfFold: false }
}

/** Shown when a value is not on the row. */
export const MISSING = '—'

/** A feature's value for this shot, ready to print, or MISSING. */
export function featureValue(feature: Feature, row: Record<string, unknown>): string {
  const x = typeof row.x === 'number' ? row.x : null
  const y = typeof row.y === 'number' ? row.y : null

  // A column on the row wins. Geometry features fall back to being worked
  // out from the shot location when there is no column (or it is empty).
  const key = feature.column ?? feature.name
  let raw: unknown = key in row ? row[key] : undefined
  if (raw == null && feature.derive) {
    raw = x != null && y != null ? feature.derive(x, y) : null
  }
  // StatsBomb leaves true/false flags empty when they are false. Once the
  // column exists, an empty value on it means "no", not "unknown".
  if (raw == null && key in row && isFlag(feature.name)) raw = false

  if (raw === undefined || raw === null || raw === '') return MISSING
  if (typeof raw === 'boolean') return raw ? 'Yes' : 'No'
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return MISSING
    const text = feature.digits != null ? raw.toFixed(feature.digits) : String(Math.round(raw * 100) / 100)
    if (!feature.unit) return text
    return feature.unit === '°' ? `${text}°` : `${text} ${feature.unit}`
  }
  return String(raw)
}

/** Raw StatsBomb flags that are left out rather than set to false. */
function isFlag(name: string): boolean {
  return (
    name === 'under_pressure' ||
    name === 'shot.first_time' ||
    name === 'shot.aerial_won' ||
    name === 'shot.one_on_one' ||
    name === 'shot.open_goal' ||
    name === 'shot.follows_dribble'
  )
}
