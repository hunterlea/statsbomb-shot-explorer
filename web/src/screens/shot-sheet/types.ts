import type { FieldKey } from '@/models/filters'

export type Nearby = {
  index: number
  /** Whether each nearby shot went in, for the pips. */
  goals: boolean[]
  onStep: (delta: 1 | -1) => void
  /** Stepping through every shot on the map, not just the ones around a click. */
  all?: boolean
}

export type FilterBy = {
  onFilter: (field: FieldKey, value: string) => void
  isFiltered: (field: FieldKey, value: string) => boolean
}
