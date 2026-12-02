import { playersInShot } from '@/data/queries'
import type { Player } from '@/data/schemas'
import { useAsync } from '@/hooks/useAsync'

/** The shot's freeze frame. An empty frame and a failed query look alike, so failures are logged. */
export function usePlayersInShot(shotId: string): { players: Player[]; loading: boolean } {
  const { value, loading } = useAsync<Player[]>(() => playersInShot(shotId), [shotId], {
    initial: [],
    failure: 'freeze frame query failed',
    onError: [],
    reset: false,
  })
  return { players: value, loading }
}
