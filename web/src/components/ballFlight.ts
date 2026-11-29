/**
 * What StatsBomb tells us about the ball after it was struck.
 *
 * StatsBomb records one thing: shot.end_location, where the shot ended, as
 * [x, y] or [x, y, z]. z is the height in yards where the ball ended: on the
 * goal line for goals, posts and shots off target, where the keeper stopped
 * it for saves. Blocked and wayward shots have no z.
 *
 * Everything else here is worked out from that and is labelled as such:
 *
 *   distance   straight line on the ground from the shot to the end point
 *   speed      that distance over the event's duration (build.R, ball_speed).
 *              duration is recorded loosely, so a speed outside
 *              MIN_SPEED..MAX_SPEED metres per second is treated as unknown.
 *
 * There is no path in between: no peak height, no curl, no speed off the
 * boot. The pitch draws a straight line, and nothing claims more.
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

export const YARD = 0.9144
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
