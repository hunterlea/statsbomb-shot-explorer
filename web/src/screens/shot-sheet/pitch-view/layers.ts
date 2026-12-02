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

/** What each pill under the pitch shows, on hover or focus. */
export const FRAME_TIP = "Every player's position at the moment of the shot, from StatsBomb's freeze frame."
export const LAYER_TIPS: Record<FreezeLayer, string> = {
  pressure: 'Rings 1, 2 and 3 metres round the shooter. Defenders within 3 metres glow.',
  nearest: 'Lines to the two closest outfield defenders: solid to the nearest, dashed to the next.',
  lane: 'The triangle from the shooter to the posts. Defenders inside it glow.',
  shadow: 'Dark areas are the goal hidden behind defenders. The yellow line is the part still open.',
  support: 'Teammates in the box or within 3 metres of the shooter glow.',
  keeper: 'A line from the shooter to the goalkeeper.',
}
