import type { ReactNode } from 'react'
import type { LoggedState, PlannedSession, SessionTemplate } from '../db/types'
import { dayShort, formatDayMonth } from '../lib/dates'
import type { TestChecklist as Checklist } from '../lib/testChecklist'
import { href } from '../routes'
import { Icon } from './Icon'

interface Props {
  /** The week's block, which the Analytics link opens. */
  blockId: string
  sessions: PlannedSession[]
  templates: Record<string, SessionTemplate>
  checks: Record<string, Checklist>
  logged: Record<string, LoggedState>
}

/** DASH-8: T1–T4 with readiness, meal / caffeine and results ticks. */
export function TestChecklist({ blockId, sessions, templates, checks, logged }: Props) {
  const tests = sessions
    .filter((s) => templates[s.templateId]?.kind === 'test')
    .sort((a, b) => templates[a.templateId].code.localeCompare(templates[b.templateId].code))
  if (tests.length === 0) return null

  return (
    <section className="test-checklist" aria-labelledby="test-checklist-heading">
      <div className="test-checklist__head">
        <h2 id="test-checklist-heading" className="section-title">
          Test Checklist
        </h2>
        <a className="link-button" href={href({ name: 'analytics', blockId })}>
          Analytics <Icon name="arrowRight" size={16} />
        </a>
      </div>
      <ul className="plain-list test-checklist__list">
        {tests.map((s) => {
          const c = checks[s.id]
          const t = templates[s.templateId]
          const started = !!logged[s.id]
          const label = !started ? 'Enter Results' : logged[s.id].finishedAt === undefined ? 'Resume' : 'View Results'
          return (
            <li key={s.id} className="card test-checklist__row">
              <div className="test-checklist__name">
                <span className="kind-tile kind-tile--test">
                  <Icon name="stopwatch" />
                </span>
                <span>
                  <strong>{t.name}</strong>
                  <span className="label">
                    {dayShort(s.date)} {formatDayMonth(s.date)} · {s.slot.toUpperCase()}
                    {s.status === 'skipped' ? ' · skipped' : ''}
                  </span>
                </span>
              </div>
              {c && (
                <ul className="plain-list test-checklist__ticks">
                  <Tick done={c.readiness}>Readiness</Tick>
                  <Tick done={c.mealCaffeine}>Meal / Caffeine</Tick>
                  <Tick done={c.results}>
                    Results {c.entered}/{c.total}
                  </Tick>
                </ul>
              )}
              <a className="button" href={href({ name: 'log', plannedSessionId: s.id })}>
                {label}
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Tick({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <li className={`tick${done ? ' tick--done' : ''}`}>
      <span className="tick__mark" aria-hidden="true">
        {done ? <Icon name="check" size={14} /> : <i />}
      </span>
      {children}
      <span className="visually-hidden">{done ? ' (done)' : ' (to do)'}</span>
    </li>
  )
}
