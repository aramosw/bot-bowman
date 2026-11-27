import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { supabase } from '../sync/supabase'

export type AuthState =
  | { status: 'unconfigured' }
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; session: Session }

/** The Supabase sign-in state, kept current across tabs and token refreshes. */
export function useAuth(): AuthState {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(({ data }) => active && setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  if (!supabase) return { status: 'unconfigured' }
  if (session === undefined) return { status: 'loading' }
  return session ? { status: 'signed-in', session } : { status: 'signed-out' }
}
