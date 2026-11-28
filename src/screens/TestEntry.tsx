import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { Icon } from '../components/Icon'
import { SLOT_TIME } from '../components/kinds'
import { MovePanel } from '../components/MovePanel'
import { StatusMark } from '../components/StatusMark'
import { TextInput } from '../components/inputs'
import { TestCard, YesNo } from '../components/TestCards'
import { TestMetrics } from '../components/TestMetrics'
import { db } from '../db/db'
import { readinessId } from '../db/readiness'
import { finishTest, saveTestSession, testSessionIdFor } from '../db/testing'
import type { PlannedSession, TestResult, TestSession } from '../db/types'
import { useTestWeek } from '../hooks/useTestWeek'
import { dayShort, formatDayMonth } from '../lib/dates'
import { testsFor } from '../lib/testBattery'
import { testChecklist } from '../lib/testChecklist'
import { weekMetrics } from '../lib/testMetrics'
import { href, navigate } from '../routes'

/** S5: the results template (TRAINING_PLAN §7.5) for one test session, saved as it's typed. */
export function TestEntry({ planned }: { planned: PlannedSession }) {
  const template = useLiveQuery(() => db.sessionTemplates.get(planned.templateId), [planned.templateId], null)
  const week = useTestWeek(planned.weekPlanId)
  const weekPlan = useLiveQuery(() => db.weekPlans.get(planned.weekPlanId), [planned.weekPlanId])
  const sessionDate = week?.sessions.find((s) => s.id === testSessionIdFor(planned.id))?.date ?? planned.date
  const readiness = useLiveQuery(() => db.readiness.get(readinessId(sessionDate)), [sessionDate], null)
  if (template === null || !week || readiness === null) return <p className="muted">Loading…</p>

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

  const check = testChecklist(code, session, results, readiness)
  const defs = testsFor(code)
  const anyStarted = results.length > 0

  async function save() {
    await finishTest(planned)
    navigate({ name: 'calendar', view: 'day', date: planned.date })
  }

  return (
    <section className="logger logger--wide test-entry">
      <a className="back-link label" href={href({ name: 'calendar', view: 'day', date: planned.date })}>
        <Icon name="chevronLeft" size={16} />
        {dayShort(planned.date)} {formatDayMonth(planned.date)}
      </a>
      <header className="logger__head">
        <p className="label logger__kicker">
          {weekPlan ? `Test week ${weekPlan.weekNo} · ` : ''}
          {planned.slot.toUpperCase()} · {SLOT_TIME[planned.slot]}
          {date !== planned.date && ` · done ${dayShort(date)} ${formatDayMonth(date)}`}
          <StatusMark status={planned.status} />
        </p>
        <h1 className="screen-title">{template?.name ?? 'Test session'}</h1>
        <ul className="plain-list check-pills" aria-label="Checklist">
          <CheckPill done={check.readiness}>Readiness</CheckPill>
          <CheckPill done={check.mealCaffeine}>Meal / caffeine</CheckPill>
          <CheckPill done={check.results} test>
            Results {check.entered} of {check.total}
          </CheckPill>
          <li>
            <a className="pill check-pills__link" href={href({ name: 'tests', weekPlanId: planned.weekPlanId })}>
              Week results <Icon name="arrowRight" size={14} />
            </a>
          </li>
        </ul>
      </header>
      <MovePanel planned={planned} />

      <div className="logger__layout">
        <div className="logger__main">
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
        </div>
        <aside className="logger__side test-entry__side">
          <Conditions planned={planned} session={session} date={date} />
          <TestMetrics metrics={weekMetrics(week.results)} codes={[code]} />
          <button className="button button--primary test-entry__save" onClick={save}>
            {finished ? 'Done' : 'Save results'}
          </button>
        </aside>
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
        <TextInput label="Test notes" value={session?.notes} onChange={(notes) => save({ notes })} />
      </label>
    </section>
  )
}

function CheckPill({ done, test, children }: { done: boolean; test?: boolean; children: ReactNode }) {
  return (
    <li className={`pill check-pill${done ? ' check-pill--done' : ''}${test ? ' check-pill--test' : ''}`}>
      {done ? <Icon name="check" size={14} /> : <i className="check-pill__ring" aria-hidden="true" />}
      {children}
      <span className="visually-hidden">{done ? ' (done)' : ' (to do)'}</span>
    </li>
  )
}
