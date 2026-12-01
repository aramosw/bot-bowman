import { useEffect, useState } from 'react'
import type { AuthState } from '../hooks/useAuth'
import { supabase } from '../sync/supabase'
import { coachIsFake } from './client'

/**
 * Whether this account may use the coach (AUTH-8). The server decides on every call; this only picks
 * the screen. `open` when access can't be read (offline, or the table isn't set up yet): the coach
 * then answers for itself. The last answer is kept per account for offline starts.
 */
export type CoachAccess = 'checking' | 'open' | 'locked' | 'signed-out'

const cacheKey = (userId: string) => `set-split.coachAccess.${userId}`

export function useCoachAccess(auth: AuthState): CoachAccess {
  const userId = auth.status === 'signed-in' ? auth.session.user.id : undefined
  const [read, setRead] = useState<{ userId: string; access: CoachAccess }>()

  useEffect(() => {
    const client = supabase
    if (!client || !userId || coachIsFake) return
    let active = true
    client
      .from('coach_access')
      .select('active')
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          setRead({ userId, access: (localStorage.getItem(cacheKey(userId)) as CoachAccess | null) ?? 'open' })
          return
        }
        const access: CoachAccess = data?.active ? 'open' : 'locked'
        localStorage.setItem(cacheKey(userId), access)
        setRead({ userId, access })
      })
    return () => {
      active = false
    }
  }, [userId])

  if (coachIsFake || !supabase || auth.status === 'unconfigured') return 'open'
  if (auth.status === 'loading') return 'checking'
  if (!userId) return 'signed-out'
  if (read?.userId === userId) return read.access
  return (localStorage.getItem(cacheKey(userId)) as CoachAccess | null) ?? 'checking'
}
