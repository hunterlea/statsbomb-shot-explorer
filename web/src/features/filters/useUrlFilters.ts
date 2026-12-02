import { useEffect, useState } from 'react'
import { filtersFromUrl, filtersToUrl, type Filter } from '@/domain/filters'

/** The filters, kept in the URL. */
export function useUrlFilters() {
  const [filters, setFilters] = useState<Filter[]>(() => filtersFromUrl(window.location.search))

  useEffect(() => {
    // Only the filter params are rewritten; anything else in the URL stays.
    const params = new URLSearchParams(window.location.search)
    params.delete('f')
    params.delete('conj')
    for (const [k, v] of new URLSearchParams(filtersToUrl(filters))) params.append(k, v)
    const qs = params.toString()
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname)
  }, [filters])

  return { filters, setFilters }
}
