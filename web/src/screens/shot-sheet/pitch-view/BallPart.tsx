import type { Shot } from '@/data/schemas'
import { ballEndOf, ballFlight } from './ballFlight'
import { BallStats, GoalMouth } from './GoalMouth'

/** The goal from the front and the ball's numbers: stacked, or side by side on a large screen. */
export function BallPart({ shot }: { shot: Shot }) {
  if (shot.x == null || shot.y == null) return null
  const ball = ballEndOf(shot)
  if (!ball) return null
  const flight = ballFlight(shot.x, shot.y, ball)
  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:gap-3">
      <GoalMouth flight={flight} className="lg:w-full lg:max-w-[440px]" />
      <BallStats flight={flight} side={flight.heightM != null} />
    </div>
  )
}
