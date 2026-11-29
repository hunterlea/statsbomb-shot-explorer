import { useEffect, useState } from 'react'
import { shotSummaries, type PlotShot, type ShotSummary } from '../queries'

/** One summary row per shot in a square, or null while they load. */
export function useAreaShots(shots: PlotShot[]): ShotSummary[] | null {
  const [rows, setRows] = useState<ShotSummary[] | null>(null)
  useEffect(() => {
    let cancelled = false
    setRows(null)
    shotSummaries(shots.map((s) => s.shot_id))
      .then((r) => {
        if (!cancelled) setRows(r)
      })
      .catch((err: unknown) => {
        console.error('area query failed', err)
        if (!cancelled) setRows([])
      })
    return () => {
      cancelled = true
    }
  }, [shots])
  return rows
}
