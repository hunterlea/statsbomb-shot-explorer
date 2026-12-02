import { useEffect, useRef, useState } from 'react'
import { shotDetail, type PlotShot } from '@/data/queries'
import type { Shot } from '@/data/schemas'

type Area = { shots: PlotShot[]; at: { left: number; top: number } }
type Nearby = { shots: PlotShot[]; index: number; all?: boolean }

/**
 * The open shot and how it was reached: the square's list (`area`), the
 * shots to step through (`nearby`), and whether the sheet is minimised.
 * The list and the stepper are cleared when `where` changes.
 */
export function useShotPick(where: string) {
  const [picked, setPicked] = useState<{ shot: Shot; row: Record<string, unknown> } | null>(null)
  const [minimised, setMinimised] = useState(false)
  const [area, setArea] = useState<Area | null>(null)
  const [nearby, setNearby] = useState<Nearby | null>(null)
  // Only the latest pick may fill the sheet.
  const pickToken = useRef(0)

  // The square's list and the nearby stepper hold shots from the old map.
  useEffect(() => {
    setArea(null)
    setNearby(null)
  }, [where])

  const pick = (s: PlotShot) => {
    setArea(null)
    const token = ++pickToken.current
    shotDetail(s.shot_id)
      .then((detail) => {
        if (token !== pickToken.current) return
        setPicked(detail)
        if (detail) setMinimised(false)
      })
      .catch((err: unknown) => {
        console.error('shot query failed', err)
        if (token === pickToken.current) setPicked(null)
      })
  }

  /** A dot on the map, with the shots around it to step through. */
  const pickOnMap = (s: PlotShot, around: PlotShot[]) => {
    setNearby({ shots: around, index: Math.max(0, around.findIndex((a) => a.shot_id === s.shot_id)) })
    pick(s)
  }

  /** A row in the square's list; the stepper then walks that list. */
  const pickInArea = (shots: PlotShot[], id: string) => {
    const index = shots.findIndex((s) => s.shot_id === id)
    if (index < 0) return
    setNearby({ shots, index })
    pick(shots[index]!)
  }

  /** Every shot on the map, from the first, to step through. */
  const exploreAll = (shots: PlotShot[]) => {
    if (!shots.length) return
    setNearby({ shots, index: 0, all: true })
    pick(shots[0]!)
  }

  /** Close the shot for good: no sheet, no tab. */
  const clear = () => {
    pickToken.current++
    setPicked(null)
    setNearby(null)
  }

  /** The next or previous nearby shot, wrapping round. */
  const stepNearby = (delta: 1 | -1) => {
    if (!nearby) return
    const n = nearby.shots.length
    const index = (nearby.index + delta + n) % n
    setNearby({ ...nearby, index })
    pick(nearby.shots[index]!)
  }

  return { picked, minimised, setMinimised, area, setArea, nearby, pickOnMap, pickInArea, exploreAll, stepNearby, clear }
}
