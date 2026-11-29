import { useEffect, useState } from 'react'
import { monthKey } from '../../supabase/functions/coach/cost'
import { supabase } from '../sync/supabase'

export type CoachSpend =
  | { status: 'loading' }
  | { status: 'unavailable'; reason: string }
  | { status: 'ok'; spentGbp: number; calls: number; month: string }

/** This month's coach spend from coach_usage (COACH-7). Read online; change `refresh` to re-read. */
export function useCoachSpend(signedIn: boolean, refresh = 0): CoachSpend {
  const [spend, setSpend] = useState<CoachSpend>({ status: 'loading' })

  useEffect(() => {
    const client = supabase
    if (!client || !signedIn) return
    let active = true
    const month = monthKey(new Date())
    client
      .from('coach_usage')
      .select('cost_gbp')
      .eq('month', month)
      .then(({ data, error }) => {
        if (!active) return
        if (error || !data) setSpend({ status: 'unavailable', reason: 'Spend can’t be read yet (the coach tables may not be set up).' })
        else setSpend({ status: 'ok', month, calls: data.length, spentGbp: data.reduce((s, r) => s + Number(r.cost_gbp ?? 0), 0) })
      })
    return () => {
      active = false
    }
  }, [signedIn, refresh])

  if (!supabase) return { status: 'unavailable', reason: 'Not connected to Supabase.' }
  if (!signedIn) return { status: 'unavailable', reason: 'Sign in to see the spend.' }
  return spend
}
