import type { FieldKey } from '@/domain/filters'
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

// The docked panel is narrow, so "Not modelled" drops to 13px there.
export const segment = (active: boolean) =>
  `h-8 min-w-0 flex-1 whitespace-nowrap rounded-md px-1.5 text-[14px] font-semibold transition-colors lg:text-[13px] ${
    active ? 'bg-yellow text-ink' : 'text-chalk hover:bg-chalk/15'
  }`
export const segmentGroup = 'flex w-full gap-0.5 rounded-lg border border-chalk/35 bg-chalk/10 p-[3px]'
