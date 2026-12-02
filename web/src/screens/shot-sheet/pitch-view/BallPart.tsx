import type { Shot } from '@/data/schemas'
import { ballEndOf, ballFlight } from './ballFlight'
import { BallStats, GoalMouth } from './GoalMouth'

/** The goal from the front and the ball's numbers. */
export function BallPart({ shot }: { shot: Shot }) {
  if (shot.x == null || shot.y == null) return null
  const ball = ballEndOf(shot)
  if (!ball) return null
  const flight = ballFlight(shot.x, shot.y, ball)
  return (
    <div className="flex flex-col gap-2">
      <GoalMouth flight={flight} />
      <BallStats flight={flight} />
    </div>
  )
}
