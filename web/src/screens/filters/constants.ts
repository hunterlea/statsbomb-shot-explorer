import type { FieldKey } from '@/models/filters'
import type { Suggestion } from '@/data/queries'

/** Fields with their own section in the panel, so the sheet leaves them out. */
export const OWN_SECTION: FieldKey[] = ['gender', 'competition', 'season', 'team', 'player', 'inModelSet', 'dataSplit']

/** Which field a search suggestion filters. */
export const SUGGESTION_FIELD: Record<Suggestion['kind'], FieldKey> = {
  Team: 'team',
  Player: 'player',
  Competition: 'competition',
}

export const PLURAL: Partial<Record<FieldKey, string>> = {
  competition: 'competitions',
  season: 'seasons',
  team: 'teams',
  player: 'players',
}

export type Options = Partial<Record<FieldKey, string[]>>
export type Ranges = Partial<Record<FieldKey, [number, number, boolean]>>
