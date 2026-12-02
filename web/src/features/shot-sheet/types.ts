import type { FieldKey } from '@/domain/filters'

export type Nearby = {
  index: number
  /** Whether each nearby shot went in, for the pips. */
  goals: boolean[]
  onStep: (delta: 1 | -1) => void
}

export type FilterBy = {
  onFilter: (field: FieldKey, value: string) => void
  isFiltered: (field: FieldKey, value: string) => boolean
}
