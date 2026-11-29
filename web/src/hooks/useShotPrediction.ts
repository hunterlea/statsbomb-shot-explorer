import { useEffect, useState } from 'react'
import type { Prediction } from '../features'
import { predictionFor } from '../queries'

/** The shot's row of predictions.parquet, or null while loading or when it has none. */
export function useShotPrediction(shotId: string): Prediction | null {
  const [prediction, setPrediction] = useState<Prediction | null>(null)
  useEffect(() => {
    let cancelled = false
    setPrediction(null)
    predictionFor(shotId)
      .then((p) => {
        if (!cancelled) setPrediction(p)
      })
      .catch((err: unknown) => console.error('prediction query failed', err))
    return () => {
      cancelled = true
    }
  }, [shotId])
  return prediction
}
