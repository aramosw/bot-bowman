// "Last time" for a swim set: the same template set in the latest earlier finished session.
import type { Session, SwimRep, SwimSetLog } from '../db/types'
import type { IsoDate } from './dates'
import { formatSwimTime } from './swimTime'

export interface PastSwimSet {
  session: Session
  log: SwimSetLog
  reps: SwimRep[]
}

export function lastSwimSet(
  templateSwimSetId: string,
  logs: SwimSetLog[],
  sessions: Session[],
  reps: SwimRep[],
  current: { sessionId: string; date: IsoDate },
): PastSwimSet | undefined {
  const byId = new Map(sessions.map((s) => [s.id, s]))
  const candidates = logs
    .filter((l) => l.templateSwimSetId === templateSwimSetId && l.sessionId !== current.sessionId)
    .map((log) => ({ log, session: byId.get(log.sessionId) }))
    .filter(
      (c): c is { log: SwimSetLog; session: Session } =>
        !!c.session && c.session.finishedAt !== undefined && c.session.date <= current.date,
    )
    .sort((a, b) => b.session.date.localeCompare(a.session.date) || (b.session.finishedAt ?? 0) - (a.session.finishedAt ?? 0))
  const best = candidates[0]
  if (!best) return undefined
  return { ...best, reps: reps.filter((r) => r.swimSetLogId === best.log.id).sort((a, b) => a.repNo - b.repNo) }
}

const range = (a?: number, b?: number, f: (n: number) => string = String) =>
  a !== undefined && b !== undefined ? `${f(a)} → ${f(b)}` : a !== undefined ? f(a) : b !== undefined ? f(b) : undefined

/** "45 → 47 (44–48) · SC 8 → 9 · RPE 7", "8.4, 8.6, 8.5 · SC 4/4/5", "as planned" */
export function summariseSwimSet(log: SwimSetLog, reps: SwimRep[] = []): string {
  if (log.status === 'skipped') return 'skipped'
  const parts: string[] = []
  if (log.detailLevel === 'as_planned') parts.push('as planned')
  else if (log.detailLevel === 'summary') {
    const times = range(log.firstS, log.lastS, formatSwimTime)
    const spread = log.minS !== undefined && log.maxS !== undefined ? ` (${formatSwimTime(log.minS)}–${formatSwimTime(log.maxS)})` : ''
    if (times) parts.push(times + spread)
    const sc = range(log.scFirst, log.scLast)
    if (sc) parts.push(`SC ${sc}`)
  } else {
    const sorted = [...reps].sort((a, b) => a.repNo - b.repNo)
    const times = sorted.filter((r) => r.timeS !== undefined).map((r) => formatSwimTime(r.timeS))
    if (times.length) parts.push(times.join(', '))
    const sc = sorted.filter((r) => r.strokeCount !== undefined).map((r) => r.strokeCount)
    if (sc.length) parts.push(`SC ${sc.join('/')}`)
  }
  if (log.setRpe !== undefined) parts.push(`RPE ${log.setRpe}`)
  return parts.join(' · ') || 'no times'
}
