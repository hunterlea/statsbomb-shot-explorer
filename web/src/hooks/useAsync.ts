import { useEffect, useState } from 'react'

type Options<T> = {
  /** The value before the first result arrives. */
  initial: T
  /** What to log if the query fails. */
  failure: string
  /** The value to show after a failure. Leave out to keep the current one. */
  onError?: T
  /** Go back to `initial` when the query restarts. Default true. */
  reset?: boolean
}

/**
 * Runs an async query whenever `deps` change and keeps the latest result.
 * A slower, older query can never overwrite a newer one.
 */
export function useAsync<T>(load: () => Promise<T>, deps: readonly unknown[], options: Options<T>): { value: T; loading: boolean } {
  const { initial, failure, onError, reset = true } = options
  const [value, setValue] = useState<T>(initial)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let cancelled = false
    if (reset) setValue(initial)
    setLoading(true)
    load()
      .then((v) => {
        if (!cancelled) setValue(v)
      })
      .catch((err: unknown) => {
        console.error(failure, err)
        if (!cancelled && onError !== undefined) setValue(onError)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return { value, loading }
}
