import { useLiveQuery } from 'dexie-react-hooks'
import { WaterHeader } from '../components/pool/Water'
import { StatusMark } from '../components/StatusMark'
import { TestMetrics } from '../components/TestMetrics'
import { db } from '../db/db'
import { readinessId } from '../db/readiness'
import { hasMainValue, testSessionIdFor } from '../db/testing'
import type { PlannedSession, Readiness, SessionTemplate, TestResult, TestSession } from '../db/types'
import { useTestMetricDefs } from '../db/settings'
import { useTestWeek } from '../hooks/useTestWeek'
import { lastWeekNo } from '../lib/blocks'
import { weekLabel } from '../lib/calendar'
import { dayShort, formatDayMonth } from '../lib/dates'
import { formatSwimTime } from '../lib/swimTime'
import { testsOf, type TestDef } from '../lib/testBattery'
import { lapTimes, weekMetrics } from '../lib/testMetrics'
import { href } from '../routes'

/** A test week's results on one page, with the derived metrics (S5, TEST-2). Laptop-friendly. */
export function TestWeekScreen({ weekPlanId }: { weekPlanId: string }) {
  const week = useLiveQuery(() => db.weekPlans.get(weekPlanId), [weekPlanId], null)
  const blockWeeks = useLiveQuery(async () => {
    const w = await db.weekPlans.get(weekPlanId)
    return w ? db.weekPlans.where('blockId').equals(w.blockId).toArray() : []
  }, [weekPlanId])
  const planned = useLiveQuery(() => db.plannedSessions.where('weekPlanId').equals(weekPlanId).sortBy('date'), [weekPlanId])
  const templates = useLiveQuery(async () => (await db.sessionTemplates.toArray()).filter((t) => t.kind === 'test'), [])
  const data = useTestWeek(weekPlanId)
  const metricDefs = useTestMetricDefs()
  const readiness = useLiveQuery(() => db.readiness.toArray(), [])
  if (week === null || !planned || !templates || !data || !readiness) return <p className="muted">Loading…</p>
  if (!week) return <p className="banner">Week not found.</p>

  const byTemplate = new Map(templates.map((t) => [t.id, t]))
  const tests = planned.filter((p) => byTemplate.has(p.templateId))
  const readinessById = new Map(readiness.map((r) => [r.id, r]))

  // A bead per test on the water: filled once its results are in.
  const entered = tests.filter((p) => data.sessions.some((s) => s.id === testSessionIdFor(p.id)))

  return (
    <>
      <WaterHeader
        back={{ href: href({ name: 'calendar', view: 'week', date: week.startDate }), label: `Week ${week.weekNo}` }}
        eyebrow={
          <>
            <span className="test-bead" aria-hidden="true">
              T
            </span>
            {weekLabel(week, blockWeeks ? lastWeekNo(blockWeeks, week.blockId) : undefined)}
            {week.notes ? ` · ${week.notes}` : ''}
          </>
        }
        title="Test Week"
      >
        {tests.length > 0 && (
          <div className="water-progress">
            <span className="water-progress__rope" aria-hidden="true">
              {tests.map((p) => (
                <i key={p.id} className={`float float--test ${entered.includes(p) ? 'float--done' : 'float--planned'}`} />
              ))}
            </span>
            <span>
              {entered.length} of {tests.length} tests in
            </span>
          </div>
        )}
      </WaterHeader>
    <section className="test-week">
      <TestMetrics metrics={weekMetrics(data.tests, metricDefs)} />

      {tests.length === 0 && <p className="muted">No tests planned this week.</p>}
      <ol className="plain-list test-week__sessions">
        {tests.map((p) => {
          const session = data.sessions.find((s) => s.id === testSessionIdFor(p.id))
          return (
            <SessionSummary
              key={p.id}
              planned={p}
              template={byTemplate.get(p.templateId)!}
              defs={testsOf(data.defs, p.templateId)}
              session={session}
              readiness={readinessById.get(session?.readinessId ?? readinessId(p.date))}
              results={data.results.filter((r) => r.testSessionId === session?.id)}
            />
          )
        })}
      </ol>
    </section>
    </>
  )
}

const yn = (v?: boolean) => (v === undefined ? undefined : v ? 'Y' : 'N')

function SessionSummary(props: {
  planned: PlannedSession
  template: SessionTemplate
  defs: TestDef[]
  session?: TestSession
  readiness?: Readiness
  results: TestResult[]
}) {
  const { planned, template, defs, session, readiness, results } = props
  const date = session?.date ?? planned.date
  const conditions = [
    readiness && `readiness ${readiness.sleep}/${readiness.soreness}/${readiness.stress}/${readiness.motivation}`,
    session?.meal && `meal ${session.meal}`,
    yn(session?.caffeine) && `caffeine ${yn(session?.caffeine)}`,
  ].filter(Boolean)

  return (
    <li className="card test-summary">
      <div className="card__head">
        <span className="kind">
          <i className="kind__dot kind__dot--test" aria-hidden="true" />
          {dayShort(date)} {formatDayMonth(date)}
        </span>
        {session ? <span className="chip chip--ok">Saved</span> : <StatusMark status={planned.status} />}
      </div>
      <h2 className="card__title test-summary__title">{template.name}</h2>
      {conditions.length > 0 && <p className="muted test-week__conditions">{conditions.join(' · ')}</p>}
      {session?.notes && <p className="test-week__conditions">{session.notes}</p>}
      <dl className="metrics">
        {defs.map((def) => (
          <div key={def.key} className="metric">
            <dt>{def.label}</dt>
            <dd>{summarise(def, results.filter((r) => r.testKey === def.key))}</dd>
          </div>
        ))}
      </dl>
      <a className={`button${session ? '' : ' button--primary'} test-summary__edit`} href={href({ name: 'log', plannedSessionId: planned.id })}>
        {session ? 'Edit Results' : 'Enter Results'}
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
