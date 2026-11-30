import { useEffect, useState } from 'react'
import { db } from '../db/db'
import { hasNoPlan } from '../db/starter'
import { setGuest, useGuest } from '../lib/guest'
import type { AuthState } from './useAuth'

export type Gate = 'checking' | 'app' | 'landing'

/**
 * Whether a visitor gets the app or the landing page (AUTH-7). Signed in, guests and builds without a
 * server get the app. A device that has never signed in but already holds a plan (it was used before
 * the landing page existed) becomes a guest, so it opens as it always did.
 */
export function useGate(auth: AuthState): Gate {
  const guest = useGuest()
  const [checked, setChecked] = useState(false)
  const signedOut = auth.status === 'signed-out'

  useEffect(() => {
    if (!signedOut || guest || checked) return
    let active = true
    void (async () => {
      const owned = await db.meta.get('device.owner')
      if (!owned && !(await hasNoPlan())) setGuest(true)
      if (active) setChecked(true)
    })().catch(() => active && setChecked(true))
    return () => {
      active = false
    }
  }, [signedOut, guest, checked])

  if (auth.status === 'loading') return 'checking'
  if (!signedOut || guest) return 'app'
  return checked ? 'landing' : 'checking'
}
