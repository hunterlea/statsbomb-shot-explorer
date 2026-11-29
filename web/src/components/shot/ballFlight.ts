import { YARD } from '../../utils/units'
/**
 * The ball after the strike. Recorded: where it ended (z, the height, is
 * missing for blocked and wayward shots). Derived: ground distance, and speed
 * from duration, unknown outside MIN_SPEED..MAX_SPEED. The path is drawn
 * straight because nothing in between is recorded.
 */


export type BallEnd = {
  x: number
  y: number
  /** Height where it ended, in yards. */
  z: number | null
  /** Average speed in yards per second, from build.R. */
  speed: number | null
  outcome: string
}

export type Flight = {
  endX: number
  endY: number
  kind: 'goal' | 'saved' | 'post' | 'off' | 'blocked' | 'wayward'
  goal: boolean
  /** Yards on the ground from the shot to the end. */
  length: number
  /** Metres, or null when not recorded. */
  heightM: number | null
  /** Km/h, rounded, or null when unknown or not believable. */
  speedKmh: number | null
}

/** Slowest and fastest believable average speeds, in metres per second. */
export const MIN_SPEED = 3
export const MAX_SPEED = 45

/** The crossbar is 8 feet up, the posts 8 yards apart (in yards). */
export const BAR = 8 / 3
export const POST_L = 36
export const POST_R = 44

function kindOf(outcome: string): Flight['kind'] {
  switch (outcome) {
    case 'Goal':
      return 'goal'
    case 'Saved':
    case 'Saved Off Target':
    case 'Saved to Post':
      return 'saved'
    case 'Post':
      return 'post'
    case 'Blocked':
      return 'blocked'
    case 'Wayward':
      return 'wayward'
    default:
      return 'off'
  }
}

export function speedKmh(yardsPerSecond: number | null | undefined): number | null {
  if (yardsPerSecond == null || !Number.isFinite(yardsPerSecond)) return null
  const ms = yardsPerSecond * YARD
  if (ms < MIN_SPEED || ms > MAX_SPEED) return null
  return Math.round(ms * 3.6)
}

export function ballFlight(shotX: number, shotY: number, end: BallEnd): Flight {
  const kind = kindOf(end.outcome)
  return {
    endX: end.x,
    endY: end.y,
    kind,
    goal: kind === 'goal',
    length: Math.hypot(end.x - shotX, end.y - shotY),
    heightM: end.z == null ? null : end.z * YARD,
    speedKmh: speedKmh(end.speed),
  }
}

/** The shot's end point, if the row has one. */
export function ballEndOf(shot: {
  end_x?: number | null
  end_y?: number | null
  end_z?: number | null
  ball_speed?: number | null
  outcome: string
}): BallEnd | null {
  if (shot.end_x == null || shot.end_y == null) return null
  return { x: shot.end_x, y: shot.end_y, z: shot.end_z ?? null, speed: shot.ball_speed ?? null, outcome: shot.outcome }
}
