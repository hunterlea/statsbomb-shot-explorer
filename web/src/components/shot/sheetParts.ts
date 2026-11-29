import type { FreezeLayer } from '../../features'
import type { FieldKey } from '../../filters'

export type Nearby = {
  index: number
  /** Whether each nearby shot went in, for the pips. */
  goals: boolean[]
  onStep: (delta: 1 | -1) => void
}

export { XG_DIGITS } from '../../utils/format'

/** The feature drawings shown when a shot opens. */
export const DEFAULT_LAYERS: Record<FreezeLayer, boolean> = {
  pressure: true,
  nearest: true,
  lane: false,
  shadow: true,
  support: false,
  keeper: false,
}

/** The toggles under the pitch, one per feature drawing, in this order. */
export const LAYER_LABELS: [FreezeLayer, string][] = [
  ['pressure', 'Pressure on the shooter'],
  ['nearest', 'Nearest defenders'],
  ['lane', 'Shooting lane'],
  ['shadow', 'Goal still open'],
  ['support', 'Teammates in support'],
  ['keeper', 'Line to the keeper'],
]

/** No drawings at all. */
export const NO_LAYERS = Object.fromEntries(Object.keys(DEFAULT_LAYERS).map((l) => [l, false])) as Record<FreezeLayer, boolean>

/** One tab in a switch on the chalk sheet: Shot or Models, freeze frame, features or data. */
export const chalkTab = (active: boolean) =>
  `h-9 rounded-md text-[14px] font-semibold ${active ? 'bg-card text-ink shadow-raised' : 'text-ink-soft'}`

export type FilterBy = {
  onFilter: (field: FieldKey, value: string) => void
  isFiltered: (field: FieldKey, value: string) => boolean
}
