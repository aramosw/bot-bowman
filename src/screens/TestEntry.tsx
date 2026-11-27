import { useLiveQuery } from 'dexie-react-hooks'
import { MovePanel } from '../components/MovePanel'
import { TextInput } from '../components/inputs'
import { ReadinessScores } from '../components/ReadinessScores'
import { TestCard, YesNo } from '../components/TestCards'
import { TestMetrics } from '../components/TestMetrics'
import { db } from '../db/db'
import { readinessId } from '../db/readiness'
import { finishTest, saveTestSession, testSessionIdFor } from '../db/testing'
import type { PlannedSession, TestResult, TestSession } from '../db/types'
import { useTestWeek } from '../hooks/useTestWeek'
import { dayShort, formatDayMonth } from '../lib/dates'
import { testsFor } from '../lib/testBattery'
import { weekMetrics } from '../lib/testMetrics'
import { href, navigate } from '../routes'

/** S5: the results template (TRAINING_PLAN §7.5) for one test session, saved as it's typed. */
export function TestEntry({ planned }: { planned: PlannedSession }) {
  const template = useLiveQuery(() => db.sessionTemplates.get(planned.templateId), [planned.templateId], null)
  const week = useTestWeek(planned.weekPlanId)
  if (template === null || !week) return <p className="muted">Loading…</p>

  const session = week.sessions.find((s) => s.id === testSessionIdFor(planned.id))
  const results = week.results.filter((r) => r.testSessionId === session?.id)
  const code = template?.code ?? ''
  const date = session?.date ?? planned.date
  const finished = session?.finishedAt !== undefined

  const byTest = new Map<string, Map<number, TestResult>>()
  for (const r of results) {
    if (!byTest.has(r.testKey)) byTest.set(r.testKey, new Map())
    byTest.get(r.testKey)!.set(r.attempt, r)
  }

  async function save() {
    await finishTest(planned)
    navigate({ name: 'home' })
  }

  return (
    <section className="logger test-entry">
      <a className="link-button" href={href({ name: 'home' })}>
        ‹ Week
      </a>
      <div className="logger__head">
        <div>
          <h1 className="screen-title">{template?.name ?? 'Test session'}</h1>
          <p className="muted">
            {dayShort(date)} {formatDayMonth(date)} · {planned.slot.toUpperCase()} ·{' '}
            <a className="link-button" href={href({ name: 'tests', weekPlanId: planned.weekPlanId })}>
              Week results
            </a>
          </p>
        </div>
        <span className={`status-chip status-chip--${planned.status}`}>{planned.status}</span>
      </div>
      <MovePanel planned={planned} />

      <Conditions planned={planned} session={session} date={date} />

      <ol className="plain-list">
        {testsFor(code).map((def) => (
          <TestCard key={def.key} planned={planned} def={def} results={byTest.get(def.key) ?? new Map()} />
        ))}
      </ol>

      <TestMetrics metrics={weekMetrics(week.results)} codes={[code]} />

      <p className="muted test-entry__blank">Leave blank anything you couldn&apos;t measure.</p>
      <div className="button-row">
        <button className="button button--primary" onClick={save}>
          {finished ? 'Done' : 'Save results'}
        </button>
      </div>
    </section>
  )
}

/** Date, readiness, meal, caffeine, who filmed, camera still, notes. */
function Conditions({ planned, session, date }: { planned: PlannedSession; session?: TestSession; date: string }) {
  const readiness = useLiveQuery(() => db.readiness.get(session?.readinessId ?? readinessId(date)), [session?.readinessId, date])
  const save = (changes: Parameters<typeof saveTestSession>[1]) => saveTestSession(planned, changes)

  return (
    <section className="card test-conditions" aria-label="Conditions">
      <h2 className="test-card__title">Conditions</h2>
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
      <div className="test-conditions__readiness">
        <span className="field">Readiness that morning (1 = worst, 5 = best)</span>
        <ReadinessScores date={date} check={readiness} />
      </div>
      <div className="test-conditions__grid">
        <label className="field">
          <span>Meal (time, what)</span>
          <TextInput label="Meal" placeholder="11:30 pasta" value={session?.meal} onChange={(meal) => save({ meal })} />
        </label>
        <div className="field">
          <span>Caffeine</span>
          <YesNo label="Caffeine" value={session?.caffeine} onChange={(caffeine) => save({ caffeine })} />
        </div>
        <label className="field">
          <span>Filmed by</span>
          <TextInput label="Filmed by" value={session?.filmedBy} onChange={(filmedBy) => save({ filmedBy })} />
        </label>
        <div className="field">
          <span>Camera still</span>
          <YesNo label="Camera still" value={session?.cameraStill} onChange={(cameraStill) => save({ cameraStill })} />
        </div>
      </div>
      {session?.cameraStill === false && (
        <p className="carry-note">Camera moved: mark the times you couldn&apos;t read off the video as pace clock (±1 s).</p>
      )}
      <label className="field">
        <span>Notes (lane crowding, how it felt)</span>
        <TextInput label="Test notes" value={session?.notes} onChange={(notes) => save({ notes })} />
      </label>
    </section>
  )
}
