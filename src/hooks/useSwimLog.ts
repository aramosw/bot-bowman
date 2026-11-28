import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { swimSetLogIdFor, type SessionKey } from '../db/logging'
import type { SwimRef } from '../db/swimLogging'
import type { Session, SwimRep, SwimSection, SwimSetLog, SwimSetOverride, TemplateSwimSet } from '../db/types'
import { lastSwimSet, type PastSwimSet } from '../lib/swimHistory'
import { orderBlocks, plannedSwimSets, type PlannedSwimSet } from '../lib/swimPlan'

/** A block with what's logged for it. */
export interface SwimSetRow {
  key: string
  ref: SwimRef
  section: SwimSection
  /** The planned block this week (template + override); absent for added blocks and older logs. */
  set?: PlannedSwimSet
  /** The template block as written, for the "this week" panel. */
  templateSet?: TemplateSwimSet
  override?: SwimSetOverride
  log?: SwimSetLog
  reps: SwimRep[]
  last?: PastSwimSet
}

/** Everything the swim logger shows for one session, kept live from Dexie. */
export function useSwimLog(key: SessionKey) {
  const { sessionId, templateId, plannedSessionId, date } = key
  const template = useLiveQuery(() => (templateId ? db.sessionTemplates.get(templateId) : undefined), [templateId])
  const planned = useLiveQuery(
    () => (plannedSessionId ? db.plannedSessions.get(plannedSessionId) : undefined),
    [plannedSessionId],
  )
  const templateSets = useLiveQuery(
    () => (templateId ? db.templateSwimSets.where('templateId').equals(templateId).toArray() : []),
    [templateId],
  )
  const session = useLiveQuery(() => db.sessions.get(sessionId), [sessionId], null)
  const logs = useLiveQuery(() => db.swimSetLogs.where('sessionId').equals(sessionId).toArray(), [sessionId])
  const reps = useLiveQuery(() => db.swimReps.where('sessionId').equals(sessionId).toArray(), [sessionId])

  const setIds = (templateSets ?? []).map((s) => s.id).sort()
  const history = useLiveQuery(async () => {
    if (setIds.length === 0) return { logs: [] as SwimSetLog[], sessions: [] as Session[], reps: [] as SwimRep[] }
    const past = (await db.swimSetLogs.where('templateSwimSetId').anyOf(setIds).toArray()).filter(
      (l) => l.sessionId !== sessionId,
    )
    const sessions = (await db.sessions.bulkGet([...new Set(past.map((l) => l.sessionId))])).filter(
      (s): s is Session => !!s,
    )
    const pastReps = await db.swimReps.where('swimSetLogId').anyOf(past.map((l) => l.id)).toArray()
    return { logs: past, sessions, reps: pastReps }
  }, [setIds.join('|'), sessionId])

  if (!templateSets || session === null || !logs || !reps || !history) return { loading: true as const }

  const plan = { templateId: templateId ?? '', swimOverrides: planned?.swimOverrides }
  const sets = plannedSwimSets(plan, templateSets)
  const raw = new Map(templateSets.map((s) => [s.id, s]))
  const logById = new Map(logs.map((l) => [l.id, l]))
  const repsFor = (log?: SwimSetLog) =>
    log ? reps.filter((r) => r.swimSetLogId === log.id).sort((a, b) => a.repNo - b.repNo) : []

  const blocks: SwimSetRow[] = sets.map((set) => {
    const log = logById.get(swimSetLogIdFor(sessionId, set.id))
    return {
      key: set.id,
      ref: { set },
      section: set.section,
      set,
      templateSet: raw.get(set.id),
      override: planned?.swimOverrides?.[set.id],
      log,
      reps: repsFor(log),
      last: lastSwimSet(set.id, history.logs, history.sessions, history.reps, { sessionId, date }),
    }
  })

  // Added blocks, logs of blocks not planned this week, and whole-section logs from before blocks:
  // kept after the plan so nothing logged disappears.
  const plannedLogIds = new Set(sets.map((s) => swimSetLogIdFor(sessionId, s.id)))
  const extras = logs
    .filter((l) => !plannedLogIds.has(l.id))
    .sort((a, b) => a.order - b.order)
    .map<SwimSetRow>((log) => ({ key: log.id, ref: { logId: log.id }, section: log.section, log, reps: repsFor(log) }))

  const omitted = orderBlocks(templateSets).filter((s) => planned?.swimOverrides?.[s.id]?.omit)

  return {
    loading: false as const,
    template,
    planned,
    session: session ?? undefined,
    blocks: [...blocks, ...extras],
    omitted,
    templateEmpty: templateSets.length === 0,
  }
}
