// All writes to synced tables go through here, so every row carries `updatedAt`.
import type { Table } from 'dexie'
import { db } from './db'
import type {
  Block,
  Exercise,
  ExerciseLog,
  PlannedSession,
  Readiness,
  Row,
  Session,
  SessionTemplate,
  SetLog,
  TemplateExercise,
  TemplateSwimSet,
  WeekPlan,
} from './types'

export interface SyncedRows {
  blocks: Block
  weekPlans: WeekPlan
  sessionTemplates: SessionTemplate
  templateExercises: TemplateExercise
  templateSwimSets: TemplateSwimSet
  plannedSessions: PlannedSession
  exercises: Exercise
  sessions: Session
  exerciseLogs: ExerciseLog
  setLogs: SetLog
  readiness: Readiness
}

export type SyncedTable = keyof SyncedRows

export const SYNCED_TABLES: SyncedTable[] = [
  'blocks',
  'weekPlans',
  'sessionTemplates',
  'templateExercises',
  'templateSwimSets',
  'plannedSessions',
  'exercises',
  'sessions',
  'exerciseLogs',
  'setLogs',
  'readiness',
]

export function table<K extends SyncedTable>(name: K): Table<SyncedRows[K], string> {
  return db[name] as unknown as Table<SyncedRows[K], string>
}

/** Runs `fn` in one read-write transaction over the named tables. */
export function transact<T>(names: SyncedTable[], fn: () => Promise<T>): Promise<T> {
  return db.transaction('rw', names.map((n) => db[n]), fn)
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
    await table(name).put(stamp({ ...current, ...changes }, Date.now()))
    return true
  })
}

export async function remove(name: SyncedTable, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  await transact([name], async () => {
    await table(name).bulkDelete(ids)
  })
}
