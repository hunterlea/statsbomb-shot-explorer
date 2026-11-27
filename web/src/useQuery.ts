import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Runs a DuckDB query and keeps the result.
 *
 * A plain hook rather than a query library, because there is one database and
 * one connection. If the number of endpoints ever grows, TanStack Query would
 * earn its place here.
 */
export function useQuery<T>(
  run: () => Promise<T>,
  deps: readonly unknown[] = [],
) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // Keeps a slow earlier query from overwriting a fast later one.
  const latest = useRef(0)

  const execute = useCallback(() => {
    const id = ++latest.current
    setLoading(true)
    setError(null)

    run()
      .then((result) => {
        if (id !== latest.current) return
        setData(result)
      })
      .catch((err: unknown) => {
        if (id !== latest.current) return
        setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (id === latest.current) setLoading(false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(execute, [execute])

  return { data, error, loading, refresh: execute }
}

/** Debounces a value, so dragging a slider does not fire a query per pixel. */
export function useDebounced<T>(value: T, delayMs = 150): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(id)
  }, [value, delayMs])

  return debounced
}