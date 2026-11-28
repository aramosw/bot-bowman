import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { href } from '../routes'
import { requestSync, useSyncState, type SyncState } from '../sync/useSync'

function describe(state: SyncState, pending: number): string {
  switch (state.phase) {
    case 'off':
      return 'Not Syncing (Signed Out)'
    case 'syncing':
      return 'Syncing…'
    case 'offline':
      return `Offline · ${pending} Change${pending === 1 ? '' : 's'} Waiting`
    case 'error':
      return 'Sync Failed'
    default:
      return pending > 0 ? `${pending} Change${pending === 1 ? '' : 's'} Waiting` : 'Synced'
  }
}

/** Full status for Settings. */
export function SyncStatus() {
  const state = useSyncState()
  const pending = useLiveQuery(() => db.outbox.count(), []) ?? 0
  const last = state.lastSyncedAt
    ? new Date(state.lastSyncedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : undefined

  return (
    <div className="sync-status">
      <p>
        <span className={`sync-dot sync-dot--${state.phase}`} aria-hidden="true" /> {describe(state, pending)}
        {last && <span className="muted"> · last synced {last}</span>}
      </p>
      {state.error && <p className="banner banner--error">{state.error}</p>}
      <button className="button" onClick={requestSync} disabled={state.phase === 'syncing'}>
        Sync Now
      </button>
    </div>
  )
}

function shortLabel(state: SyncState, pending: number): string {
  switch (state.phase) {
    case 'syncing':
      return 'Syncing'
    case 'offline':
      return 'Offline'
    case 'error':
      return 'Sync Failed'
    default:
      return pending > 0 ? `${pending} Waiting` : 'Synced'
  }
}

/** Dot and one word in the app bar, linking to Settings. */
export function SyncDot() {
  const state = useSyncState()
  const pending = useLiveQuery(() => db.outbox.count(), []) ?? 0
  if (state.phase === 'off') return null
  const phase = state.phase === 'idle' && pending > 0 ? 'pending' : state.phase
  return (
    <a className="sync-link label" href={href({ name: 'settings' })} title={describe(state, pending)} aria-label={describe(state, pending)}>
      <span className={`sync-dot sync-dot--${phase}`} />
      {shortLabel(state, pending)}
    </a>
  )
}
