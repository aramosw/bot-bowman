import { describe, expect, it } from 'vitest'
import { buildSeed } from '../db/seed'
import type { Exercise } from '../db/types'
import { buildRecords, groupSessions, parseDate, parseLog, splitLine, unknownExercises } from './importLog'
import { normaliseName } from './exercises'

const templates = buildSeed().sessionTemplates

const LOG = `Date,Session,Exercise,Set,Weight (kg),Reps,Notes
25/11/2026,Upper A,Pull-up,1,BW,10,
25/11/2026,Upper A,Pull-up,2,BW,10,
25/11/2026,Upper A,Pull-up,3,BW,6,
25/11/2026,Upper A,Seated row,1,59,8,
25/11/2026,Upper A,Seated row,2,59,8,
25/11/2026,Upper A,Seated row,3,59,7,Try heavier
26/11/2026,Lower B,Hip thrust,1,30,6,"Go down to 25, re-find load"
26/11/2026,Lower B,Back squat,1,"80,5",5,`

describe('parseDate', () => {
  it.each([
    ['25/11/2026', '2026-11-25'],
    ['5/1/27', '2027-01-05'],
    ['2026-11-25', '2026-11-25'],
    ['25 Nov 2026', '2026-11-25'],
    ['25 November 2026', '2026-11-25'],
    ['31/02/2026', undefined],
    ['yesterday', undefined],
  ])('%s', (text, iso) => expect(parseDate(text)).toBe(iso))
})

describe('splitLine', () => {
  it('splits commas outside quotes, or tabs', () => {
    expect(splitLine('a,"b, c",d')).toEqual(['a', 'b, c', 'd'])
    expect(splitLine('a\tb, c\td')).toEqual(['a', 'b, c', 'd'])
  })
})

describe('parseLog', () => {
  it('reads the header format, bodyweight and quoted cells', () => {
    const { rows, errors } = parseLog(LOG)
    expect(errors).toEqual([])
    expect(rows).toHaveLength(8)
    expect(rows[0]).toMatchObject({ date: '2026-11-25', session: 'Upper A', exercise: 'Pull-up', setNo: 1, bodyweight: true, reps: 10 })
    expect(rows[0].weight).toBeUndefined()
    expect(rows[5]).toMatchObject({ weight: 59, reps: 7, note: 'Try heavier' })
    expect(rows[6].note).toBe('Go down to 25, re-find load')
    expect(rows[7].weight).toBe(80.5)
  })

  it('fills blank date, session and exercise down and counts sets', () => {
    const { rows, errors } = parseLog(
      ['25/11/2026\tUpper A\tT-bar row\t\t40\t8', '\t\t\t\t40\t8', '\t\t\t\t40\t6', '\t\tLateral raise\t\t8\t10'].join('\n'),
    )
    expect(errors).toEqual([])
    expect(rows.map((r) => [r.date, r.session, r.exercise, r.setNo])).toEqual([
      ['2026-11-25', 'Upper A', 'T-bar row', 1],
      ['2026-11-25', 'Upper A', 'T-bar row', 2],
      ['2026-11-25', 'Upper A', 'T-bar row', 3],
      ['2026-11-25', 'Upper A', 'Lateral raise', 1],
    ])
  })

  it('reports unreadable lines with their line number', () => {
    const { rows, errors } = parseLog('Date,Session,Exercise,Set,Weight,Reps\n32/13/2026,A,Squat,1,80,5\n25/11/2026,A,Squat,1,heavy,5')
    expect(rows).toEqual([])
    expect(errors).toEqual([
      { line: 2, message: 'Can\'t read the date "32/13/2026"' },
      { line: 3, message: 'Can\'t read the weight "heavy"' },
    ])
  })
})

describe('grouping and records', () => {
  const sessions = groupSessions(parseLog(LOG).rows, templates)
  const catalogue: Exercise[] = [{ id: 'ex-pullup', name: 'Pull up', unit: 'bw' }]

  it('groups by date and session and matches templates by name', () => {
    expect(sessions.map((s) => [s.id, s.templateId, s.exercises.map((e) => e.name)])).toEqual([
      ['imp-2026-11-25-upper-a', 'tpl-UA', ['Pull-up', 'Seated row']],
      ['imp-2026-11-26-lower-b', 'tpl-LB', ['Hip thrust', 'Back squat']],
    ])
  })

  it('lists names missing from the catalogue, flagging bodyweight ones', () => {
    expect(unknownExercises(sessions, catalogue).map((e) => [e.name, e.bodyweight])).toEqual([
      ['Seated row', false],
      ['Hip thrust', false],
      ['Back squat', false],
    ])
  })

  it('builds the same ids every time, with notes carried forward', () => {
    const ids: Record<string, string> = {
      'pull up': 'ex-pullup', 'seated row': 'ex-row', 'hip thrust': 'ex-hip', 'back squat': 'ex-squat',
    }
    const a = buildRecords(sessions, (n) => ids[n])
    const b = buildRecords(groupSessions(parseLog(LOG).rows, templates), (n) => ids[n])
    expect(a).toEqual(b)
    expect(a.sessions).toHaveLength(2)
    expect(a.setLogs).toHaveLength(8)
    expect(a.setLogs.find((s) => s.note === 'Try heavier')).toMatchObject({
      id: 'imp-2026-11-25-upper-a-seated-row-3', exerciseId: 'ex-row', carryForward: true, weight: 59, reps: 7,
    })
    expect(a.sessions[0]).toMatchObject({ origin: 'import', templateId: 'tpl-UA' })
    expect(a.sessions[0].finishedAt).toBeDefined()
  })

  it('refuses to build when an exercise has no choice', () => {
    expect(() => buildRecords(sessions, (n) => (n === normaliseName('Pull-up') ? 'ex-pullup' : undefined))).toThrow(
      'No exercise chosen for "Seated row"',
    )
  })
})
