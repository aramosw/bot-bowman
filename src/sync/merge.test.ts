import { describe, expect, it } from 'vitest'
import { decide } from './merge'

describe('decide', () => {
  it('takes a newer remote row', () => {
    expect(decide({ localExists: true, localUpdatedAt: 10, remoteUpdatedAt: 20, remoteDeleted: false })).toEqual({
      action: 'put', clearPending: false,
    })
  })

  it('adds rows that only exist remotely', () => {
    expect(decide({ localExists: false, remoteUpdatedAt: 5, remoteDeleted: false }).action).toBe('put')
  })

  it('skips rows that are already up to date', () => {
    expect(decide({ localExists: true, localUpdatedAt: 20, remoteUpdatedAt: 20, remoteDeleted: false }).action).toBe('skip')
  })

  it('keeps a newer unpushed local change', () => {
    expect(decide({ localExists: true, localUpdatedAt: 30, pendingAt: 30, remoteUpdatedAt: 20, remoteDeleted: false })).toEqual({
      action: 'skip', clearPending: false,
    })
  })

  it('lets a newer remote change beat an older unpushed one', () => {
    expect(decide({ localExists: true, localUpdatedAt: 10, pendingAt: 10, remoteUpdatedAt: 20, remoteDeleted: false })).toEqual({
      action: 'put', clearPending: true,
    })
  })

  it('applies remote deletions', () => {
    expect(decide({ localExists: true, localUpdatedAt: 10, remoteUpdatedAt: 20, remoteDeleted: true }).action).toBe('delete')
    expect(decide({ localExists: false, remoteUpdatedAt: 20, remoteDeleted: true }).action).toBe('skip')
  })

  it('replaces a row as new as the remote one when refreshing columns', () => {
    const row = { localExists: true, localUpdatedAt: 20, remoteUpdatedAt: 20, remoteDeleted: false, refresh: true }
    expect(decide(row)).toEqual({ action: 'put', clearPending: false })
    expect(decide({ ...row, localUpdatedAt: 30 }).action).toBe('skip')
    expect(decide({ ...row, localUpdatedAt: 30, pendingAt: 30 })).toEqual({ action: 'skip', clearPending: false })
  })
})
