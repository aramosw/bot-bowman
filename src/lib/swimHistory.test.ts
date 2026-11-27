import { describe, expect, it } from 'vitest'
import type { Session, SwimRep, SwimSetLog } from '../db/types'
import { lastSwimSet, summariseSwimSet } from './swimHistory'

const session = (id: string, date: string, finished = true): Session => ({
  id, date, slot: 'pm', kind: 'swim', startedAt: 1, finishedAt: finished ? Date.parse(date) : undefined, origin: 'logger',
})
const log = (id: string, sessionId: string, extra: Partial<SwimSetLog> = {}): SwimSetLog => ({
  id, sessionId, templateSwimSetId: 'tss-main', order: 0, section: 'main', description: '', detailLevel: 'summary',
  status: 'done', source: 'pace_clock', precisionS: 1, ...extra,
})
const rep = (swimSetLogId: string, repNo: number, timeS?: number, strokeCount?: number): SwimRep => ({
  id: `${swimSetLogId}-${repNo}`, sessionId: 'x', swimSetLogId, repNo, timeS, strokeCount, source: 'pace_clock', precisionS: 1,
})

describe('lastSwimSet', () => {
  const sessions = [session('a', '2026-12-09'), session('b', '2026-12-16'), session('c', '2026-12-23', false), session('d', '2027-01-06')]
  const logs = [log('la', 'a'), log('lb', 'b'), log('lc', 'c'), log('ld', 'd'), log('other', 'b', { templateSwimSetId: 'x' })]
  const current = { sessionId: 'now', date: '2026-12-30' }

  it('finds the latest earlier finished session with that set', () => {
    expect(lastSwimSet('tss-main', logs, sessions, [rep('lb', 2), rep('lb', 1)], current)).toMatchObject({
      session: { id: 'b' },
      log: { id: 'lb' },
      reps: [{ repNo: 1 }, { repNo: 2 }],
    })
  })

  it('is undefined the first time', () => {
    expect(lastSwimSet('tss-main', logs, sessions, [], { sessionId: 'now', date: '2026-12-01' })).toBeUndefined()
  })
})

describe('summariseSwimSet', () => {
  it('summarises a summary entry', () => {
    expect(summariseSwimSet(log('l', 's', { firstS: 45, lastS: 47, minS: 44, maxS: 48, scFirst: 8, scLast: 9, setRpe: 7 }))).toBe(
      '45 → 47 (44–48) · SC 8 → 9 · RPE 7',
    )
  })

  it('summarises per-rep entry', () => {
    expect(summariseSwimSet(log('l', 's', { detailLevel: 'per_rep' }), [rep('l', 2, 8.6, 4), rep('l', 1, 8.4, 4)])).toBe(
      '8.4, 8.6 · SC 4/4',
    )
  })

  it('names skipped, as planned and empty sets', () => {
    expect(summariseSwimSet(log('l', 's', { status: 'skipped' }))).toBe('skipped')
    expect(summariseSwimSet(log('l', 's', { detailLevel: 'as_planned' }))).toBe('as planned')
    expect(summariseSwimSet(log('l', 's'))).toBe('no times')
  })
})
