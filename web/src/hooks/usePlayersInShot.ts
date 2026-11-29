import { useEffect, useState } from 'react'
import { playersInShot } from '../queries'
import type { Player } from '../types'

/** The shot's freeze frame. An empty frame and a failed query look alike, so failures are logged. */
export function usePlayersInShot(shotId: string): { players: Player[]; loading: boolean } {
  const [players, setPlayers] = useState<Player[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    playersInShot(shotId)
      .then((rows) => {
        if (!cancelled) setPlayers(rows)
      })
      .catch((err: unknown) => {
        console.error('freeze frame query failed', err)
        if (!cancelled) setPlayers([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [shotId])
  return { players, loading }
}
