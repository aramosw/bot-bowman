// All writes to synced tables go through here, so every row carries `updatedAt` and every change
// is queued in the outbox (in the same transaction) for the next sync push.
import type { Table } from 'dexie'
import { db } from './db'
import type {
  Block,
  CoachMessage,
  Conversation,
  EvidenceItem,
  Exercise,
  ExerciseLog,
  Niggle,
  PlanChange,
  PlannedSession,
  Proposal,
  Readiness,
  Row,
  Session,
  SessionTemplate,
  SetLog,
  Settings,
  SwimRep,
  SwimSetLog,
  TemplateExercise,
  TemplateSwimSet,
  TemplateTest,
  TestResult,
  TestSession,
  WeekPlan,
} from './types'

export interface SyncedRows {
  blocks: Block
  weekPlans: WeekPlan
  sessionTemplates: SessionTemplate
  templateExercises: TemplateExercise
  templateSwimSets: TemplateSwimSet
  templateTests: TemplateTest
  plannedSessions: PlannedSession
  exercises: Exercise
  sessions: Session
  exerciseLogs: ExerciseLog
  setLogs: SetLog
  readiness: Readiness
  swimSetLogs: SwimSetLog
  swimReps: SwimRep
  testSessions: TestSession
  testResults: TestResult
  niggles: Niggle
  settings: Settings
  conversations: Conversation
  messages: CoachMessage
  proposals: Proposal
  planChanges: PlanChange
  evidenceItems: EvidenceItem
}

export type SyncedTable = keyof SyncedRows

export const SYNCED_TABLES: SyncedTable[] = [
  'blocks',
  'weekPlans',
  'sessionTemplates',
  'templateExercises',
  'templateSwimSets',
  'templateTests',
  'plannedSessions',
  'exercises',
  'sessions',
  'exerciseLogs',
  'setLogs',
  'readiness',
  'swimSetLogs',
  'swimReps',
  'testSessions',
  'testResults',
  'niggles',
  'settings',
  'conversations',
  'messages',
  'proposals',
  'planChanges',
  'evidenceItems',
]

export function table<K extends SyncedTable>(name: K): Table<SyncedRows[K], string> {
  return db[name] as unknown as Table<SyncedRows[K], string>
}

/** Runs `fn` in one read-write transaction over the named tables (and the outbox). */
export function transact<T>(names: SyncedTable[], fn: () => Promise<T>): Promise<T> {
  return db.transaction('rw', [...names.map((n) => db[n]), db.outbox], fn)
}

export const outboxKey = (name: SyncedTable, id: string) => `${name}:${id}`

function queue(name: SyncedTable, ids: string[], at: number, deleted = false) {
  return db.outbox.bulkPut(ids.map((id) => ({ key: outboxKey(name, id), table: name, id, at, deleted })))
}

function stamp<T extends Row>(row: T, now: number): T {
  return { ...row, updatedAt: now }
}

export async function save<K extends SyncedTable>(name: K, row: SyncedRows[K]): Promise<void> {
  await saveMany(name, [row])
}

export async function saveMany<K extends SyncedTable>(
  name: K,
  rows: SyncedRows[K][],
): Promise<void> {
  if (rows.length === 0) return
  const now = Date.now()
  await transact([name], async () => {
    await table(name).bulkPut(rows.map((r) => stamp(r, now)))
    await queue(name, rows.map((r) => r.id), now)
  })
}

/**
 * Writes rows with the `updatedAt` they carry (0 when unset) and queues them at that time, instead of
 * stamping now, so any real edit made elsewhere wins over them, on the server and on pull. For
 * upgrading seeded data: give the row a time just after the copy it replaces, since a tie goes to the
 * server's copy on pull (sync/merge.ts).
 */
export async function saveKeepingTime<K extends SyncedTable>(name: K, rows: SyncedRows[K][]): Promise<void> {
  if (rows.length === 0) return
  await transact([name], async () => {
    await table(name).bulkPut(rows.map((r) => ({ ...r, updatedAt: r.updatedAt ?? 0 })))
    await db.outbox.bulkPut(
      rows.map((r) => ({ key: outboxKey(name, r.id), table: name, id: r.id, at: r.updatedAt ?? 0, deleted: false })),
    )
  })
}

/** Merges `changes` into an existing row. Returns false if the row doesn't exist. */
export async function patch<K extends SyncedTable>(
  name: K,
  id: string,
  changes: Partial<SyncedRows[K]>,
): Promise<boolean> {
  return transact([name], async () => {
    const current = await table(name).get(id)
    if (!current) return false
    const now = Date.now()
    await table(name).put(stamp({ ...current, ...changes }, now))
    await queue(name, [id], now)
    return true
  })
}

/** Deletes rows; the deletion syncs as a tombstone. */
export async function remove(name: SyncedTable, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  await transact([name], async () => {
    await table(name).bulkDelete(ids)
    await queue(name, ids, Date.now(), true)
  })
}
