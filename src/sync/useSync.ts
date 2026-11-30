// Runs sync while signed in: on start, on reconnect, when the app comes back to the foreground,
// 2 s after local changes, and every 5 minutes. One run at a time.
import { liveQuery } from 'dexie'
import { useEffect, useSyncExternalStore } from 'react'
import { db } from '../db/db'
import { claimDevice } from '../db/deviceOwner'
import { applyPlanUpdates } from '../db/planUpdates'
import type { AuthState } from '../hooks/useAuth'
import { syncOnce } from './engine'
import { supabaseRemote } from './remote'
import { supabase } from './supabase'

export interface SyncState {
  phase: 'off' | 'idle' | 'syncing' | 'offline' | 'error'
  lastSyncedAt?: number
  error?: string
}

let state: SyncState = { phase: 'off' }
const listeners = new Set<() => void>()
let runNow: (() => void) | undefined

function setState(next: Partial<SyncState>) {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

/** "Sync now" button. */
export function requestSync(): void {
  runNow?.()
}

const DEBOUNCE_MS = 2000
const INTERVAL_MS = 5 * 60 * 1000

export function useSyncRunner(auth: AuthState): void {
  const userId = auth.status === 'signed-in' ? auth.session.user.id : undefined
  const email = auth.status === 'signed-in' ? auth.session.user.email : undefined

  useEffect(() => {
    if (!userId || !supabase) {
      setState({ phase: 'off', error: undefined })
      return
    }
    const remote = supabaseRemote(supabase)
    let running = false
    let again = false
    let stopped = false
    let debounce: number | undefined
    // Before anything syncs: another account's data leaves the device (AUTH-5).
    let claimed: Promise<unknown> | undefined

    async function run() {
      if (stopped) return
      if (!navigator.onLine) return setState({ phase: 'offline' })
      if (running) {
        again = true
        return
      }
      running = true
      setState({ phase: 'syncing' })
      try {
        claimed ??= claimDevice(userId!, email).catch((e: unknown) => {
          claimed = undefined
          throw e
        })
        await claimed
        await syncOnce(remote, userId!)
        // Once per device, from the freshly pulled plan; its writes queue the next push.
        await applyPlanUpdates()
        setState({ phase: 'idle', lastSyncedAt: Date.now(), error: undefined })
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        if (!navigator.onLine || /failed to fetch|network/i.test(message)) setState({ phase: 'offline' })
        else setState({ phase: 'error', error: message })
      } finally {
        running = false
        if (again && !stopped) {
          again = false
          void run()
        }
      }
    }

    runNow = () => void run()
    void run()

    const onOnline = () => void run()
    const onOffline = () => setState({ phase: 'offline' })
    const onVisible = () => document.visibilityState === 'visible' && void run()
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
    const interval = window.setInterval(() => void run(), INTERVAL_MS)
    const outbox = liveQuery(() => db.outbox.count()).subscribe((count) => {
      if (count === 0) return
      window.clearTimeout(debounce)
      debounce = window.setTimeout(() => void run(), DEBOUNCE_MS)
    })

    return () => {
      stopped = true
      runNow = undefined
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(interval)
      window.clearTimeout(debounce)
      outbox.unsubscribe()
    }
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps -- the email follows the user id
}
