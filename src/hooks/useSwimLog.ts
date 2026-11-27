import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { sectionLogIdFor, swimSetLogIdFor, type SessionKey } from '../db/logging'
import type { SwimRef } from '../db/swimLogging'
import type { Session, SwimRep, SwimSection, SwimSetLog, SwimSetOverride, TemplateSwimSet } from '../db/types'
import { lastSwimSet, type PastSwimSet } from '../lib/swimHistory'
import { isDetailedSection, plannedSwimSets, SECTIONS, type PlannedSwimSet } from '../lib/swimPlan'

/** A planned set with what's logged for it. */
export interface SwimSetRow {
  key: string
  ref: SwimRef
  section: SwimSection
  /** The planned set this week (template + override); absent for added sets. */
  set?: PlannedSwimSet
  /** The template set as written, for the "this week" panel. */
  templateSet?: TemplateSwimSet
  override?: SwimSetOverride
  log?: SwimSetLog
  reps: SwimRep[]
  last?: PastSwimSet
}

/** A non-main section, logged as a whole. */
export interface SwimSectionRow {
  section: SwimSection
  ref: SwimRef
  sets: Array<{ set: PlannedSwimSet; templateSet: TemplateSwimSet; override?: SwimSetOverride }>
  log?: SwimSetLog
}

export type SwimBlock = { type: 'section'; row: SwimSectionRow } | { type: 'set'; row: SwimSetRow }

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

  const plannedIds = new Set(sets.map((s) => s.id))
  const sectionIds = new Set(SECTIONS.map((s) => sectionLogIdFor(sessionId, s)))
  // Added sets, and logs for sets no longer planned this week (kept so nothing logged disappears).
  const extras = logs.filter(
    (l) => !sectionIds.has(l.id) && !(l.templateSwimSetId && plannedIds.has(l.templateSwimSetId)),
  )

  const blocks: SwimBlock[] = []
  for (const section of SECTIONS) {
    const inSection = sets.filter((s) => s.section === section)
    if (isDetailedSection(section)) {
      for (const set of inSection) {
        const log = logById.get(swimSetLogIdFor(sessionId, set.id))
        blocks.push({
          type: 'set',
          row: {
            key: set.id,
            ref: { set },
            section,
            set,
            templateSet: raw.get(set.id),
            override: planned?.swimOverrides?.[set.id],
            log,
            reps: repsFor(log),
            last: lastSwimSet(set.id, history.logs, history.sessions, history.reps, { sessionId, date }),
          },
        })
      }
    } else if (inSection.length) {
      blocks.push({
        type: 'section',
        row: {
          section,
          ref: { section, sets: inSection },
          sets: inSection.map((set) => ({ set, templateSet: raw.get(set.id)!, override: planned?.swimOverrides?.[set.id] })),
          log: logById.get(sectionLogIdFor(sessionId, section)),
        },
      })
    }
    for (const log of extras.filter((l) => l.section === section).sort((a, b) => a.order - b.order)) {
      blocks.push({ type: 'set', row: { key: log.id, ref: { logId: log.id }, section, log, reps: repsFor(log) } })
    }
  }

  const omitted = templateSets
    .filter((s) => planned?.swimOverrides?.[s.id]?.omit)
    .sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section) || a.order - b.order)

  return {
    loading: false as const,
    template,
    planned,
    session: session ?? undefined,
    blocks,
    omitted,
    templateEmpty: templateSets.length === 0,
  }
}
