import type { Prediction } from '@/domain/xgModels'
import { predictionFor } from '@/data/queries'
import { useAsync } from '@/hooks/useAsync'

/** The shot's row of predictions.parquet, or null while loading or when it has none. */
export function useShotPrediction(shotId: string): Prediction | null {
  return useAsync<Prediction | null>(() => predictionFor(shotId), [shotId], {
    initial: null,
    failure: 'prediction query failed',
  }).value
}
