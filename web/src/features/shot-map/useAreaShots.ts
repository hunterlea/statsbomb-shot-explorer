import { shotSummaries, type PlotShot, type ShotSummary } from '@/data/queries'
import { useAsync } from '@/hooks/useAsync'

/** One summary row per shot in a square, or null while they load. */
export function useAreaShots(shots: PlotShot[]): ShotSummary[] | null {
  return useAsync<ShotSummary[] | null>(() => shotSummaries(shots.map((s) => s.shot_id)), [shots], {
    initial: null,
    failure: 'area query failed',
    onError: [],
  }).value
}
