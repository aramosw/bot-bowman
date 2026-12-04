import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { Icon } from '../components/Icon'
import { LoggerHeader, type ProgressBead } from '../components/LoggerHeader'
import { MovePanel } from '../components/MovePanel'
import { NumberInput, RpeKeys, TextInput } from '../components/inputs'
import { TestCard, YesNo } from '../components/TestCards'
import { TestMetrics } from '../components/TestMetrics'
import { db } from '../db/db'
import { readinessId } from '../db/readiness'
import { discardTestSession, finishTest, saveTestSession, testSessionIdFor } from '../db/testing'
import type { PlannedSession, TestResult, TestSession } from '../db/types'
import { useTestMetricDefs } from '../db/settings'
import { useTestWeek } from '../hooks/useTestWeek'
import { dayShort, formatDayMonth } from '../lib/dates'
import { srpe } from '../lib/status'
import { testsOf } from '../lib/testBattery'
import { testChecklist } from '../lib/testChecklist'
import { weekMetrics } from '../lib/testMetrics'
import { returnSpot } from '../lib/calendarReturn'
import { confirmAction } from '../lib/confirm'
import { href, navigate } from '../routes'

/** S5: the results template (TRAINING_PLAN §7.5) for one test session, saved as it's typed. */
export function TestEntry({ planned }: { planned: PlannedSession }) {
  const template = useLiveQuery(() => db.sessionTemplates.get(planned.templateId), [planned.templateId], null)

  const week = useTestWeek(planned.weekPlanId)
  const metricDefs = useTestMetricDefs()
  const sessionDate = week?.sessions.find((s) => s.id === testSessionIdFor(planned.id))?.date ?? planned.date
  const readiness = useLiveQuery(() => db.readiness.get(readinessId(sessionDate)), [sessionDate], null)
  if (template === null || !week || readiness === null) return <p className="muted">Loading…</p>

  const session = week.sessions.find((s) => s.id === testSessionIdFor(planned.id))
  const results = week.results.filter((r) => r.testSessionId === session?.id)
  const date = session?.date ?? planned.date
  const finished = session?.finishedAt !== undefined

  const byTest = new Map<string, Map<number, TestResult>>()
  for (const r of results) {
    if (!byTest.has(r.testKey)) byTest.set(r.testKey, new Map())
    byTest.get(r.testKey)!.set(r.attempt, r)
  }

  const defs = testsOf(week.defs, planned.templateId)
  const check = testChecklist(defs, session, results, readiness)
  const anyStarted = results.length > 0

  async function save() {
    await finishTest(planned)
    navigate({ name: 'calendar', ...returnSpot(planned.date) })
  }

  async function discard() {
    const message =
      'Discard these results? Every time, split, note and the meal, caffeine and load are deleted, and the test goes back to planned. Readiness stays. This can’t be undone.'
    if (!(await confirmAction(message, { confirmLabel: 'Discard', danger: true }))) return
    await discardTestSession(planned.id)
    navigate({ name: 'calendar', ...returnSpot(planned.date) })
  }

  // A bead a test, filled once something is in for it.
  const beads: ProgressBead[] = defs.map((d) => ({ key: d.key, state: byTest.has(d.key) ? 'done' : 'open' }))

  return (
    <>
      <LoggerHeader
        date={planned.date}
        slot={planned.slot}
        kind="test"
        title={template?.name ?? 'Test Session'}
        status={planned.status}
        note={date !== planned.date ? `Done ${dayShort(date)} ${formatDayMonth(date)}` : undefined}
        beads={beads}
        progress={`Results ${check.entered} of ${check.total}`}
      >
        <ul className="plain-list check-pills" aria-label="Checklist">
          <CheckPill done={check.readiness}>Readiness</CheckPill>
          <CheckPill done={check.mealCaffeine}>Meal / Caffeine</CheckPill>
          <li>
            <a className="check-pill check-pills__link" href={href({ name: 'tests', weekPlanId: planned.weekPlanId })}>
              Week Results <Icon name="arrowRight" size={14} />
            </a>
          </li>
        </ul>
      </LoggerHeader>
    <section className="logger test-entry">
      <MovePanel planned={planned} />

      {defs.length === 0 && (
        <p className="banner">
          No tests in this session yet.{' '}
          <a href={href({ name: 'template', templateId: planned.templateId })}>Add them on the Plan tab</a>.
        </p>
      )}
      <ol className="plain-list logger__list test-entry__cards">
        {defs.map((def, i) => (
          <TestCard
            key={def.key}
            planned={planned}
            def={def}
            results={byTest.get(def.key) ?? new Map()}
            startOpen={byTest.has(def.key) || (!anyStarted && i === 0)}
          />
        ))}
      </ol>
      <p className="muted test-entry__blank">Leave blank anything you couldn&apos;t measure. Values save as you type.</p>
      <div className="test-entry__side">
        <Conditions planned={planned} session={session} date={date} />
        <TestLoad planned={planned} session={session} />
        <TestMetrics metrics={weekMetrics(week.tests, metricDefs)} templateId={planned.templateId} />
        <button className="button button--primary test-entry__save" onClick={save}>
          {finished ? 'Done' : 'Save Results'}
        </button>
        {(session || anyStarted) && (
          <button className="button button--quiet" onClick={discard}>
            Discard Results
          </button>
        )}
      </div>
    </section>
    </>
  )
}

/** Tests are near-maximal efforts, so the session RPE starts at 10 until changed. */
const TEST_RPE = 10

/** Session RPE and duration → sRPE, so the test counts towards the week's load (DASH-5). */
function TestLoad({ planned, session }: { planned: PlannedSession; session?: TestSession }) {
  const rpe = session?.sessionRpe ?? TEST_RPE
  const save = (changes: { sessionRpe?: number; durationMin?: number }) =>
    saveTestSession(planned, { sessionRpe: rpe, durationMin: session?.durationMin, ...changes })
  const load = srpe(rpe, session?.durationMin)

  return (
    <section className="card test-load" aria-labelledby="test-load-heading">
      <div className="card__head">
        <h2 id="test-load-heading" className="card__title">
          Load
        </h2>
        <span className="muted">Counts towards the week</span>
      </div>
      <div className="field">
        <span>Session RPE</span>
        <RpeKeys label="Session RPE" value={rpe} onPick={(n) => save({ sessionRpe: n })} />
      </div>
      <div className="finish__row">
        <label className="field">
          <span>Duration (min), warm-up included</span>
          <NumberInput label="Duration in minutes" placeholder="min" value={session?.durationMin} onChange={(durationMin) => save({ durationMin })} />
        </label>
        <p className="finish__load">
          <span className="finish__load-value">{load ?? '–'}</span>
          <span>sRPE</span>
        </p>
      </div>
    </section>
  )
}

/** Date, meal, caffeine, notes. Readiness is the day's own check (S3). */
function Conditions({ planned, session, date }: { planned: PlannedSession; session?: TestSession; date: string }) {
  const save = (changes: Parameters<typeof saveTestSession>[1]) => saveTestSession(planned, changes)

  return (
    <section className="card test-conditions" aria-label="Conditions">
      <h2 className="label">Conditions</h2>
      <label className="field">
        <span>Date{date !== planned.date ? ` (planned ${formatDayMonth(planned.date)})` : ''}</span>
        <input
          className="input"
          type="date"
          aria-label="Test date"
          value={date}
          onChange={(e) => e.target.value && save({ date: e.target.value })}
        />
      </label>
      <div className="test-conditions__grid">
        <label className="field">
          <span>Meal (time, what)</span>
          <TextInput label="Meal" placeholder="11:30 pasta" value={session?.meal} onChange={(meal) => save({ meal })} />
        </label>
        <div className="field">
          <span>Caffeine</span>
          <YesNo label="Caffeine" value={session?.caffeine} onChange={(caffeine) => save({ caffeine })} />
        </div>
      </div>
      <label className="field">
        <span>Notes (lane crowding, how it felt)</span>
        <TextInput multiline label="Test notes" value={session?.notes} onChange={(notes) => save({ notes })} />
      </label>
    </section>
  )
}

function CheckPill({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <li className={`check-pill${done ? ' check-pill--done' : ''}`}>
      {done ? <Icon name="check" size={14} /> : <i className="check-pill__ring" aria-hidden="true" />}
      {children}
      <span className="visually-hidden">{done ? ' (done)' : ' (to do)'}</span>
    </li>
  )
}
