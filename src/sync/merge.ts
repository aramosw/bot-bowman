// What to do with a row pulled from the server, given the local copy and any unpushed local change.
// Last write wins on `updatedAt` (the time of the write on the device that made it).

export interface MergeInput {
  /** The local row's updatedAt, or undefined when there's no local row. */
  localUpdatedAt?: number
  localExists: boolean
  /** The unpushed local change for this row, if any. */
  pendingAt?: number
  remoteUpdatedAt: number
  remoteDeleted: boolean
  /**
   * Re-reading rows to fill in columns this device didn't know when it first pulled them:
   * a remote row as new as the local one replaces it (it's the same write, with every column).
   */
  refresh?: boolean
}

export interface MergeDecision {
  action: 'put' | 'delete' | 'skip'
  /** The local change lost to a newer remote one: drop it from the outbox. */
  clearPending: boolean
}

export function decide(input: MergeInput): MergeDecision {
  const { localExists, pendingAt, remoteUpdatedAt, remoteDeleted } = input
  const localAt = input.localUpdatedAt ?? 0

  if (pendingAt !== undefined) {
    // A local change newer than the server's: keep it; the next push sends it.
    if (pendingAt > remoteUpdatedAt) return { action: 'skip', clearPending: false }
    return { action: remoteDeleted ? 'delete' : 'put', clearPending: true }
  }
  if (remoteDeleted) return { action: localExists ? 'delete' : 'skip', clearPending: false }
  if (localExists && (input.refresh ? localAt > remoteUpdatedAt : localAt >= remoteUpdatedAt)) {
    return { action: 'skip', clearPending: false }
  }
  return { action: 'put', clearPending: false }
}
