// Writes for the swim logger (S4). Deterministic ids, as in logging.ts: one row per section or
// planned set per session, one row per rep number, so two devices merge instead of duplicating.
import { newId } from '../lib/exercises'
import { formatSwimSet, isDetailedSection, orderBlocks, SECTIONS, type PlannedSwimSet } from '../lib/swimPlan'
import { DEFAULT_TIME_SOURCE, TIME_PRECISION_S } from '../lib/swimTime'
import { db } from './db'
import {
  ensureSession,
  LOG_TABLES,
  refreshStatus,
  sectionLogIdFor,
  swimRepIdFor,
  swimSetLogIdFor,
  type SessionKey,
} from './logging'
import { patch, remove, save, saveMany, transact } from './repo'
import type {
  SwimBlockType,
  SwimRep,
  SwimSection,
  SwimSetLog,
  SwimSetOverride,
  SwimSetStatus,
  TemplateSwimSet,
  ValueSource,
} from './types'

/** What a swim log row is for: a whole section, a planned speed / main set, or an existing row. */
export type SwimRef =
  | { section: SwimSection; sets: PlannedSwimSet[] }
  | { set: PlannedSwimSet }
  | { logId: string }

export function describeSet(set: PlannedSwimSet): string {
  return [formatSwimSet(set), set.description].filter(Boolean).join(' · ')
}

function swimKey(key: SessionKey): SessionKey {
  return { ...key, kind: 'swim' }
}

async function ensureSwimLog(sessionId: string, ref: SwimRef): Promise<SwimSetLog> {
  if ('logId' in ref) {
    const log = await db.swimSetLogs.get(ref.logId)
    if (!log) throw new Error(`Swim set log ${ref.logId} not found`)
    return log
  }
  const base = { sessionId, source: DEFAULT_TIME_SOURCE, precisionS: TIME_PRECISION_S[DEFAULT_TIME_SOURCE] }
  if ('section' in ref) {
    const id = sectionLogIdFor(sessionId, ref.section)
    const existing = await db.swimSetLogs.get(id)
    if (existing) return existing
    const log: SwimSetLog = {
      ...base,
      id,
      section: ref.section,
      order: SECTIONS.indexOf(ref.section) * 1000,
      description: ref.sets.map(describeSet).join(' | '),
      detailLevel: 'as_planned',
      status: 'open',
    }
    await save('swimSetLogs', log)
    return log
  }
  const { set } = ref
  const id = swimSetLogIdFor(sessionId, set.id)
  const existing = await db.swimSetLogs.get(id)
  if (existing) return existing
  const log: SwimSetLog = {
    ...base,
    id,
    templateSwimSetId: set.id,
    section: set.section,
    order: SECTIONS.indexOf(set.section) * 1000 + set.order,
    description: describeSet(set),
    reps: set.reps,
    distanceM: set.distanceM,
    detailLevel: isDetailedSection(set.section) ? 'summary' : 'as_planned',
    status: 'done',
  }
  await save('swimSetLogs', log)
  return log
}

const SWIM_TABLES = [...LOG_TABLES]

/** Marks a section (or a set) as planned, skipped, or back to not marked (SWIM-4). */
export async function setSwimStatus(key: SessionKey, ref: SwimRef, status: SwimSetStatus): Promise<void> {
  await transact(SWIM_TABLES, async () => {
    await ensureSession(swimKey(key))
    const log = await ensureSwimLog(key.sessionId, ref)
    const changes: Partial<SwimSetLog> = { status }
    if (status === 'done' && !isDetailedSection(log.section)) changes.detailLevel = 'as_planned'
    await save('swimSetLogs', { ...log, ...changes })
    await refreshStatus(key.sessionId)
  })
}

/** Merges changes into a swim set log: mode, summary times, stroke counts, RPE, note, source. */
export async function saveSwimSet(key: SessionKey, ref: SwimRef, changes: Partial<SwimSetLog>): Promise<void> {
  await transact(SWIM_TABLES, async () => {
    await ensureSession(swimKey(key))
    const log = await ensureSwimLog(key.sessionId, ref)
    const next: SwimSetLog = { ...log, ...changes }
    if (changes.source) next.precisionS = changes.precisionS ?? TIME_PRECISION_S[changes.source]
    await save('swimSetLogs', next)
    if (changes.source) {
      const reps = await db.swimReps.where('swimSetLogId').equals(log.id).toArray()
      for (const r of reps) await save('swimReps', { ...r, source: next.source, precisionS: next.precisionS })
    }
    await refreshStatus(key.sessionId)
  })
}

/** One rep's time / stroke count (SWIM-2). The source comes from the set. */
export async function saveSwimRep(
  key: SessionKey,
  ref: SwimRef,
  repNo: number,
  changes: Partial<Pick<SwimRep, 'timeS' | 'strokeCount' | 'condition'>>,
): Promise<void> {
  await transact(SWIM_TABLES, async () => {
    await ensureSession(swimKey(key))
    const log = await ensureSwimLog(key.sessionId, ref)
    const id = swimRepIdFor(log.id, repNo)
    const existing = await db.swimReps.get(id)
    await save('swimReps', {
      id,
      sessionId: key.sessionId,
      swimSetLogId: log.id,
      repNo,
      ...existing,
      ...changes,
      source: log.source,
      precisionS: log.precisionS,
    })
    if (log.status !== 'done') await save('swimSetLogs', { ...log, status: 'done' })
    await refreshStatus(key.sessionId)
  })
}

export interface NewSwimSet {
  section: SwimSection
  reps: number
  distanceM: number
  stroke: string
  description: string
}

/** A set that wasn't in the plan. Returns the new log id. */
export async function addSwimSet(key: SessionKey, set: NewSwimSet): Promise<string> {
  return transact(SWIM_TABLES, async () => {
    await ensureSession(swimKey(key))
    const id = newId('ssl')
    await save('swimSetLogs', {
      id,
      sessionId: key.sessionId,
      section: set.section,
      order: SECTIONS.indexOf(set.section) * 1000 + 900,
      description: [formatSwimSet(set), set.description].filter(Boolean).join(' · '),
      reps: set.reps,
      distanceM: set.distanceM,
      detailLevel: isDetailedSection(set.section) ? 'summary' : 'as_planned',
      status: 'done',
      source: DEFAULT_TIME_SOURCE,
      precisionS: TIME_PRECISION_S[DEFAULT_TIME_SOURCE],
    })
    return id
  })
}

/** Removes an added set and its reps. */
export async function removeSwimSet(key: SessionKey, logId: string): Promise<void> {
  await transact(SWIM_TABLES, async () => {
    const reps = await db.swimReps.where('swimSetLogId').equals(logId).toArray()
    await remove('swimReps', reps.map((r) => r.id))
    await remove('swimSetLogs', [logId])
    await refreshStatus(key.sessionId)
  })
}

/**
 * Merges `changes` into this week's change to one template swim set (an `undefined` field clears
 * it); `undefined` resets the set to the template. Merging happens here, in the transaction, so
 * quick successive edits of different fields can't overwrite each other.
 */
export async function setSwimOverride(
  plannedSessionId: string,
  templateSwimSetId: string,
  changes: SwimSetOverride | undefined,
): Promise<void> {
  await transact(SWIM_TABLES, async () => {
    const planned = await db.plannedSessions.get(plannedSessionId)
    if (!planned) return
    const overrides = { ...planned.swimOverrides }
    const merged = changes ? { ...overrides[templateSwimSetId], ...changes } : {}
    const clean = Object.fromEntries(
      Object.entries(merged).filter(([, v]) => v !== undefined && v !== '' && v !== false),
    )
    if (Object.keys(clean).length) overrides[templateSwimSetId] = clean
    else delete overrides[templateSwimSetId]
    await patch('plannedSessions', plannedSessionId, { swimOverrides: overrides })
    const session = await db.sessions.where('plannedSessionId').equals(plannedSessionId).first()
    if (session) await refreshStatus(session.id)
  })
}

/** Saves `blocks` numbered 0, 1, 2… in the given order (only rows whose number changes are written). */
async function renumber(blocks: TemplateSwimSet[]): Promise<void> {
  await saveMany(
    'templateSwimSets',
    blocks.map((b, i) => ({ ...b, order: i })).filter((b, i) => blocks[i].order !== b.order),
  )
}

/** A new block of `type` at the end of the template; older templates are renumbered on the way. */
export async function addTemplateBlock(templateId: string, type: SwimBlockType): Promise<void> {
  await transact(['templateSwimSets'], async () => {
    const blocks = orderBlocks(await db.templateSwimSets.where('templateId').equals(templateId).toArray())
    await renumber(blocks)
    await save('templateSwimSets', {
      id: newId('tss'),
      templateId,
      section: type,
      order: blocks.length,
      reps: 1,
      distanceM: type === 'speed' ? 15 : 100,
      stroke: '',
      description: '',
    })
  })
}

/** Moves a block one place up (-1) or down (+1). */
export async function moveTemplateBlock(templateId: string, id: string, delta: number): Promise<void> {
  await transact(['templateSwimSets'], async () => {
    const blocks = orderBlocks(await db.templateSwimSets.where('templateId').equals(templateId).toArray())
    const i = blocks.findIndex((b) => b.id === id)
    const j = i + delta
    if (i === -1 || j < 0 || j >= blocks.length) return
    ;[blocks[i], blocks[j]] = [blocks[j], blocks[i]]
    await renumber(blocks)
  })
}

export const SOURCE_OPTIONS: Array<{ source: ValueSource; label: string }> = [
  { source: 'pace_clock', label: `Pace clock ±${TIME_PRECISION_S.pace_clock} s` },
  { source: 'video', label: `Video ±${TIME_PRECISION_S.video} s` },
]
