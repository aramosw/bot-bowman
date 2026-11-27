import { useLiveQuery } from 'dexie-react-hooks'
import { TestMetrics } from '../components/TestMetrics'
import { db } from '../db/db'
import { readinessId } from '../db/readiness'
import { hasMainValue, testSessionIdFor } from '../db/testing'
import type { PlannedSession, Readiness, SessionTemplate, TestResult, TestSession } from '../db/types'
import { useTestWeek } from '../hooks/useTestWeek'
import { weekLabel } from '../lib/calendar'
import { dayShort, formatDayMonth } from '../lib/dates'
import { formatSwimTime } from '../lib/swimTime'
import { testsFor, type TestDef } from '../lib/testBattery'
import { lapTimes, weekMetrics } from '../lib/testMetrics'
import { href } from '../routes'

/** A test week's results on one page, with the derived metrics (S5, TEST-2). Laptop-friendly. */
export function TestWeekScreen({ weekPlanId }: { weekPlanId: string }) {
  const week = useLiveQuery(() => db.weekPlans.get(weekPlanId), [weekPlanId], null)
  const planned = useLiveQuery(() => db.plannedSessions.where('weekPlanId').equals(weekPlanId).sortBy('date'), [weekPlanId])
  const templates = useLiveQuery(async () => (await db.sessionTemplates.toArray()).filter((t) => t.kind === 'test'), [])
  const data = useTestWeek(weekPlanId)
  const readiness = useLiveQuery(() => db.readiness.toArray(), [])
  if (week === null || !planned || !templates || !data || !readiness) return <p className="muted">Loading…</p>
  if (!week) return <p className="banner">Week not found.</p>

  const byTemplate = new Map(templates.map((t) => [t.id, t]))
  const tests = planned.filter((p) => byTemplate.has(p.templateId))
  const readinessById = new Map(readiness.map((r) => [r.id, r]))

  return (
    <section className="test-week">
      <a className="link-button" href={href({ name: 'home' })}>
        ‹ Week
      </a>
      <h1 className="screen-title">Test results</h1>
      <p className="muted">
        {weekLabel(week)}
        {week.notes ? ` · ${week.notes}` : ''}
      </p>

      <TestMetrics metrics={weekMetrics(data.results)} codes={['T1', 'T3', 'T4']} />

      {tests.length === 0 && <p className="muted">No tests planned this week.</p>}
      <ol className="plain-list test-week__sessions">
        {tests.map((p) => {
          const session = data.sessions.find((s) => s.id === testSessionIdFor(p.id))
          return (
            <SessionSummary
              key={p.id}
              planned={p}
              template={byTemplate.get(p.templateId)!}
              session={session}
              readiness={readinessById.get(session?.readinessId ?? readinessId(p.date))}
              results={data.results.filter((r) => r.testSessionId === session?.id)}
            />
          )
        })}
      </ol>
    </section>
  )
}

const yn = (v?: boolean) => (v === undefined ? undefined : v ? 'Y' : 'N')

function SessionSummary(props: {
  planned: PlannedSession
  template: SessionTemplate
  session?: TestSession
  readiness?: Readiness
  results: TestResult[]
}) {
  const { planned, template, session, readiness, results } = props
  const date = session?.date ?? planned.date
  const conditions = [
    readiness && `readiness ${readiness.sleep}/${readiness.soreness}/${readiness.stress}/${readiness.motivation}`,
    session?.meal && `meal ${session.meal}`,
    yn(session?.caffeine) && `caffeine ${yn(session?.caffeine)}`,
    session?.filmedBy && `filmed by ${session.filmedBy}`,
    yn(session?.cameraStill) && `camera still ${yn(session?.cameraStill)}`,
  ].filter(Boolean)

  return (
    <li className="card test-card">
      <div className="test-card__head">
        <h2 className="test-card__title">{template.name}</h2>
        <span className="muted">
          {dayShort(date)} {formatDayMonth(date)}
        </span>
        <span className={`status-chip status-chip--${planned.status}`}>{planned.status}</span>
      </div>
      {conditions.length > 0 && <p className="muted test-week__conditions">{conditions.join(' · ')}</p>}
      {session?.notes && <p className="test-week__conditions">{session.notes}</p>}
      <dl className="metrics">
        {testsFor(template.code).map((def) => (
          <div key={def.key} className="metric">
            <dt>{def.label}</dt>
            <dd>{summarise(def, results.filter((r) => r.testKey === def.key))}</dd>
          </div>
        ))}
      </dl>
      <a className="link-button" href={href({ name: 'log', plannedSessionId: planned.id })}>
        {session ? 'Edit results' : 'Enter results'}
      </a>
    </li>
  )
}

const list = (values?: Array<number | null>) => (values ?? []).map((v) => (v === null ? '–' : String(v))).join('/')

/** One line per test: the main number(s), then splits as laps, stroke counts and the rest. */
function summarise(def: TestDef, results: TestResult[]): string {
  const done = results.filter((r) => hasMainValue(def, r)).sort((a, b) => a.attempt - b.attempt)
  if (done.length === 0) return '–'
  if (def.kind === 'lift') {
    const r = done[0]
    const load = r.weight !== undefined ? `${r.weight} kg` : def.bodyweight ? 'BW' : '? kg'
    return `${load} × ${r.reps}${r.rir !== undefined ? ` @ RIR ${r.rir}` : ''}`
  }
  if (def.kind === 'jump') {
    const r = done[0]
    return `${r.value} cm${r.frames !== undefined ? ` (${r.frames} frames @ ${r.fps} fps)` : ''}`
  }
  return done
    .map((r) => {
      const parts = [`${formatSwimTime(r.value)}${r.source === 'pace_clock' ? ' (pace clock)' : ''}`]
      if (r.splits?.some((s) => s !== null)) parts.push(`laps ${lapTimes(r.splits, r.value).map((l) => (l === null ? '–' : formatSwimTime(l))).join(' · ')}`)
      if (r.strokeCounts) parts.push(`strokes ${def.strokes?.join('/')} ${list(r.strokeCounts)}`)
      if (r.breaths) parts.push(`breaths ${list(r.breaths)}`)
      if (r.udkCounts) parts.push(`UDK ${list(r.udkCounts)}`)
      if (r.breakoutM !== undefined) parts.push(`breakout ${r.breakoutM} m`)
      if (r.pulloutOk !== undefined) parts.push(`pullout ${r.pulloutOk ? 'OK' : 'not OK'}`)
      if (r.stops) parts.push(`stops: ${r.stops}`)
      return parts.join(', ')
    })
    .join(' | ')
}
