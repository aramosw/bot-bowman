// Local Dexie rows ↔ Supabase rows. Columns must match supabase/migrations (a test checks this).
import type { Row } from '../db/types'
import type { SyncedRows, SyncedTable } from '../db/repo'

type ColumnType = 'text' | 'number' | 'boolean' | 'json'

const t = 'text' as const
const n = 'number' as const
const b = 'boolean' as const

/** Synced fields per table, besides `id` and `updatedAt`. */
export const COLUMNS: { [K in SyncedTable]: Partial<Record<keyof SyncedRows[K], ColumnType>> } = {
  blocks: { name: t, startDate: t, endDate: t, slotTimes: 'json', layouts: 'json', namedLayouts: 'json' },
  weekPlans: { blockId: t, weekNo: n, startDate: t, type: t, notes: t, layoutId: t },
  sessionTemplates: { code: t, name: t, kind: t, order: n, archived: b },
  templateExercises: {
    templateId: t, exerciseId: t, order: n, sets: n, repMin: n, repMax: n, targetRir: n, restS: n, notes: t,
  },
  templateSwimSets: {
    templateId: t, order: n, section: t, reps: n, distanceM: n, stroke: t, description: t, restS: n, intervalS: n,
    target: t,
  },
  templateTests: {
    templateId: t, order: n, key: t, label: t, kind: t, attempts: n, distanceM: n, stroke: t, splits: 'json',
    strokes: 'json', breaths: 'json', udk: 'json', breakout: b, pullout: b, stops: b, frames: b, bodyweight: b,
    hint: t,
  },
  plannedSessions: {
    weekPlanId: t, templateId: t, date: t, slot: t, status: t, movedToDate: t, overrides: 'json',
    swimOverrides: 'json', movedFromDate: t, movedFromSlot: t,
  },
  exercises: { name: t, unit: t, category: t, fatigueMarker: b, mainLift: b },
  sessions: {
    plannedSessionId: t, templateId: t, date: t, slot: t, kind: t, startedAt: n, finishedAt: n,
    durationMin: n, sessionRpe: n, srpe: n, notes: t, origin: t,
  },
  exerciseLogs: {
    sessionId: t, templateExerciseId: t, exerciseId: t, order: n, status: t, substitutedForExerciseId: t,
  },
  setLogs: {
    sessionId: t, exerciseLogId: t, exerciseId: t, setNo: n, weight: n, reps: n, value: n, rir: n, note: t,
    carryForward: b, source: t, precision: n, frames: n, fps: n,
  },
  readiness: { date: t, sleep: n, soreness: n, stress: n, motivation: n, note: t },
  swimSetLogs: {
    sessionId: t, templateSwimSetId: t, order: n, section: t, description: t, detailLevel: t, status: t, reps: n,
    distanceM: n, setRpe: n, note: t, firstS: n, lastS: n, minS: n, maxS: n, scFirst: n, scLast: n, source: t,
    precisionS: n,
  },
  swimReps: {
    sessionId: t, swimSetLogId: t, repNo: n, timeS: n, strokeCount: n, condition: t, source: t, precisionS: n,
  },
  testSessions: {
    plannedSessionId: t, weekPlanId: t, blockId: t, code: t, date: t, readinessId: t, meal: t, caffeine: b,
    filmedBy: t, cameraStill: b, notes: t, finishedAt: n, sessionRpe: n, durationMin: n, srpe: n, loadKind: t,
  },
  testResults: {
    testSessionId: t, testKey: t, attempt: n, value: n, unit: t, splits: 'json', strokeCounts: 'json',
    breaths: 'json', udkCounts: 'json', breakoutM: n, pulloutOk: b, stops: t, weight: n, reps: n, rir: n,
    frames: n, fps: n, source: t, precision: n, note: t,
  },
  niggles: { bodyArea: t, severity: n, startDate: t, endDate: t, note: t },
  settings: { thresholds: 'json', coach: 'json', niggleAdvice: 'json', strokeCountStrokes: 'json', testMetrics: 'json' },
  conversations: { sessionId: t, kind: t, title: t, createdAt: n },
  messages: { conversationId: t, role: t, content: t, proposalIds: 'json', createdAt: n },
  proposals: {
    createdAt: n, trigger: t, batchId: t, conversationId: t, sessionId: t, targetType: t, targetId: t,
    change: 'json', before: 'json', diff: t, warnings: 'json', rationale: t, evidenceIds: 'json', evidenceGrade: t, source: t,
    signals: 'json', checkText: t, status: t, decidedAt: n,
  },
  planChanges: { proposalId: t, targetType: t, targetId: t, before: 'json', after: 'json', at: n },
  evidenceItems: {
    title: t, claim: t, implications: t, grade: t, sources: 'json', verified: b, caveats: t, tags: 'json',
  },
}

export const REMOTE_TABLE: Record<SyncedTable, string> = {
  blocks: 'blocks',
  weekPlans: 'week_plans',
  sessionTemplates: 'session_templates',
  templateExercises: 'template_exercises',
  templateSwimSets: 'template_swim_sets',
  templateTests: 'template_tests',
  plannedSessions: 'planned_sessions',
  exercises: 'exercises',
  sessions: 'sessions',
  exerciseLogs: 'exercise_logs',
  setLogs: 'set_logs',
  readiness: 'readiness',
  swimSetLogs: 'swim_set_logs',
  swimReps: 'swim_reps',
  testSessions: 'test_sessions',
  testResults: 'test_results',
  niggles: 'niggles',
  settings: 'settings',
  conversations: 'conversations',
  messages: 'messages',
  proposals: 'proposals',
  planChanges: 'plan_changes',
  evidenceItems: 'evidence_items',
}

/** repMin → rep_min; `order` is a reserved word in SQL, so it's stored as `position`. */
export function remoteColumn(field: string): string {
  if (field === 'order') return 'position'
  return field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
}

export type RemoteRow = Record<string, unknown> & { id: string; updated_at: number; deleted: boolean }

export function toRemote(name: SyncedTable, row: Row, userId: string): RemoteRow {
  const out: RemoteRow = { user_id: userId, id: row.id, updated_at: row.updatedAt ?? 0, deleted: false }
  const source = row as unknown as Record<string, unknown>
  for (const field of Object.keys(COLUMNS[name])) {
    out[remoteColumn(field)] = source[field] ?? null
  }
  return out
}

export function tombstone(id: string, at: number, userId: string): RemoteRow {
  return { user_id: userId, id, updated_at: at, deleted: true }
}

export function fromRemote<K extends SyncedTable>(name: K, rec: Record<string, unknown>): SyncedRows[K] {
  const row: Record<string, unknown> = { id: rec.id, updatedAt: Number(rec.updated_at ?? 0) }
  for (const [field, type] of Object.entries(COLUMNS[name]) as Array<[string, ColumnType]>) {
    const value = rec[remoteColumn(field)]
    if (value === null || value === undefined) continue
    if (type === 'number') row[field] = Number(value)
    else if (type === 'boolean') row[field] = value === true || value === 'true'
    else row[field] = value
  }
  return row as unknown as SyncedRows[K]
}
