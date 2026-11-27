import { describe, expect, it } from 'vitest'
import type { ExerciseLog, SetLog } from '../db/types'
import { deriveStatus, srpe } from './status'

const planned = [
  { templateExerciseId: 'te-squat', sets: 2 },
  { templateExerciseId: 'te-calf', sets: 1 },
]

function log(te: string, status: ExerciseLog['status'] = 'done'): ExerciseLog {
  return { id: `el-${te}`, sessionId: 's', templateExerciseId: te, exerciseId: `ex-${te}`, order: 0, status }
}

function set(te: string, setNo: number, values: Partial<SetLog> = { weight: 80, reps: 5 }): SetLog {
  return {
    id: `el-${te}-${setNo}`, sessionId: 's', exerciseLogId: `el-${te}`, exerciseId: `ex-${te}`,
    setNo, carryForward: false, source: 'manual', ...values,
  }
}

describe('deriveStatus', () => {
  const allSets = [set('te-squat', 1), set('te-squat', 2), set('te-calf', 1)]

  it('stays planned until finished', () => {
    expect(deriveStatus({ finished: false, planned, logs: [log('te-squat'), log('te-calf')], sets: allSets })).toBe('planned')
  })

  it('is done when every planned set is logged', () => {
    expect(deriveStatus({ finished: true, planned, logs: [log('te-squat'), log('te-calf')], sets: allSets })).toBe('done')
  })

  it('counts a substitute as done', () => {
    const logs = [log('te-squat'), log('te-calf', 'substituted')]
    expect(deriveStatus({ finished: true, planned, logs, sets: allSets })).toBe('done')
  })

  it('is partial with a skipped exercise', () => {
    const logs = [log('te-squat'), log('te-calf', 'skipped')]
    expect(deriveStatus({ finished: true, planned, logs, sets: allSets.slice(0, 2) })).toBe('partial')
  })

  it('is partial when sets are short or empty', () => {
    const logs = [log('te-squat'), log('te-calf')]
    const sets = [set('te-squat', 1), set('te-squat', 2, { note: 'no values' }), set('te-calf', 1)]
    expect(deriveStatus({ finished: true, planned, logs, sets })).toBe('partial')
  })

  it('is done for a finished session with an empty template', () => {
    expect(deriveStatus({ finished: true, planned: [], logs: [], sets: [] })).toBe('done')
  })
})

describe('srpe', () => {
  it('multiplies RPE by minutes', () => {
    expect(srpe(7, 55)).toBe(385)
    expect(srpe(undefined, 55)).toBeUndefined()
  })
})
