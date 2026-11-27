import { describe, expect, it } from 'vitest'
import type { Session, SetLog } from '../db/types'
import { carryForwardNotes, lastPerformance, summariseSets } from './history'

function session(id: string, date: string, finished = true): Session {
  return { id, date, slot: 'am', kind: 'gym', startedAt: 1, finishedAt: finished ? Date.parse(date) : undefined, origin: 'logger' }
}

function set(sessionId: string, setNo: number, extra: Partial<SetLog> = {}): SetLog {
  return {
    id: `${sessionId}-${setNo}`, sessionId, exerciseLogId: `${sessionId}-el`, exerciseId: 'ex-row',
    setNo, weight: 59, reps: 8, carryForward: false, source: 'manual', ...extra,
  }
}

const sessions = [
  session('s1', '2026-11-25'),
  session('s2', '2026-12-02'),
  session('s3', '2026-12-09', false), // unfinished
  session('s4', '2026-12-16'),
]
const sets = [
  set('s1', 1), set('s1', 2),
  set('s2', 2, { reps: 7 }), set('s2', 1, { note: 'Try heavier', carryForward: true }),
  set('s2', 3, { note: 'grip slipped' }),
  set('s3', 1, { weight: 62 }),
  set('s4', 1, { exerciseId: 'ex-other' }),
]

describe('lastPerformance', () => {
  it('picks the latest finished session with that exercise, sets in order', () => {
    const last = lastPerformance('ex-row', sessions, sets, { date: '2026-12-09', sessionId: 's3' })
    expect(last?.session.id).toBe('s2')
    expect(last?.sets.map((s) => s.setNo)).toEqual([1, 2, 3])
  })

  it('ignores sessions after the date being logged', () => {
    expect(lastPerformance('ex-row', sessions, sets, { date: '2026-12-01' })?.session.id).toBe('s1')
  })

  it('returns undefined when the exercise was never logged', () => {
    expect(lastPerformance('ex-new', sessions, sets)).toBeUndefined()
  })
})

describe('carryForwardNotes', () => {
  it('returns only notes flagged for next time', () => {
    const last = lastPerformance('ex-row', sessions, sets, { date: '2026-12-09' })
    expect(carryForwardNotes(last)).toEqual(['Try heavier'])
  })

  it('stops showing once a newer session is logged', () => {
    const later = [...sessions, session('s5', '2026-12-23')]
    const laterSets = [...sets, set('s5', 1)]
    const last = lastPerformance('ex-row', later, laterSets, { date: '2026-12-30' })
    expect(carryForwardNotes(last)).toEqual([])
  })
})

describe('summariseSets', () => {
  it('formats each unit', () => {
    expect(summariseSets([set('a', 1), set('a', 2, { reps: 7 })], 'kg')).toBe('59×8 · 59×7 kg')
    expect(summariseSets([set('a', 1, { weight: undefined, reps: 10 }), set('a', 2, { weight: 5 })], 'bw')).toBe('BW×10 · +5×8')
    expect(summariseSets([set('a', 1, { weight: undefined, reps: undefined, value: 30.7 })], 'cm')).toBe('30.7 cm')
    expect(summariseSets([], 'kg')).toBe('No sets')
  })
})
