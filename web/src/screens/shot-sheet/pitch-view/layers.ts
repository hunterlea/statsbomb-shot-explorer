import type { FreezeLayer } from '@/models/xgModels'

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
