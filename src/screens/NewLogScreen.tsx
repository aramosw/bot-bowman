import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { sortTemplates } from '../db/templates'
import { ensureSession } from '../db/logging'
import type { Slot } from '../db/types'
import { appToday } from '../lib/clock'
import { dayShort, formatDayMonth } from '../lib/dates'
import { newId } from '../lib/exercises'
import { href, navigate } from '../routes'
import { Icon } from '../components/Icon'

/** Log a gym or swim session that isn't on the plan (another day, an extra session, or a past one). */
export function NewLogScreen() {
  const [date, setDate] = useState(appToday())
  const [slot, setSlot] = useState<Slot>('am')
  const [templateId, setTemplateId] = useState('')
  const templates = useLiveQuery(() => db.sessionTemplates.toArray(), [])
  const planned = useLiveQuery(
    () => db.plannedSessions.where('date').equals(date).toArray(),
    [date],
  )
  const recent = useLiveQuery(() => db.sessions.orderBy('date').reverse().limit(15).toArray(), [])
  if (!templates || !planned || !recent) return <p className="muted">Loading…</p>

  // Gym and swim templates the user hasn't archived (PLAN-7).
  const sorted = sortTemplates(templates.filter((t) => (t.kind === 'gym' || t.kind === 'swim') && !t.archived))
  const name = (id?: string) => templates.find((t) => t.id === id)?.name
  const plannedHere = planned.filter((p) => templates.some((t) => t.id === p.templateId && (t.kind === 'gym' || t.kind === 'swim')))

  async function start() {
    const sessionId = newId('s')
    const kind = templates?.find((t) => t.id === templateId)?.kind === 'swim' ? 'swim' : 'gym'
    await ensureSession({ sessionId, date, slot, templateId: templateId || undefined, kind })
    navigate({ name: 'session', sessionId })
  }

  return (
    <section className="new-log">
      <a className="back-link label" href={href({ name: 'home' })}>
        <Icon name="chevronLeft" size={16} />
        This Week
      </a>
      <h1 className="screen-title">Log an Unplanned Session</h1>
      <div className="card new-log__form">
        <label className="field">
          <span>Date</span>
          <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>Slot</span>
          <select className="input" value={slot} onChange={(e) => setSlot(e.target.value as Slot)}>
            <option value="am">AM</option>
            <option value="pm">PM</option>
          </select>
        </label>
        <label className="field">
          <span>Template</span>
          <select className="input" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
            <option value="">None (add exercises as you go)</option>
            {sorted.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        {plannedHere.length > 0 && (
          <p className="banner">
            Planned that day:{' '}
            {plannedHere.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ', '}
                <a href={href({ name: 'log', plannedSessionId: p.id })}>{name(p.templateId)}</a>
              </span>
            ))}
            . Log it there so it counts towards the plan.
          </p>
        )}
        <div className="button-row">
          <button className="button button--primary" onClick={start}>
            Start
          </button>
        </div>
      </div>

      <h2 className="section-title">Recent Sessions</h2>
      {recent.length === 0 ? (
        <p className="muted">Nothing logged yet.</p>
      ) : (
        <ul className="plain-list recent">
          {recent.map((s) => (
            <li key={s.id}>
              <a
                className="card card--link"
                href={href(s.plannedSessionId ? { name: 'log', plannedSessionId: s.plannedSessionId } : { name: 'session', sessionId: s.id })}
              >
                <strong>
                  {dayShort(s.date)} {formatDayMonth(s.date)} · {name(s.templateId) ?? (s.kind === 'swim' ? 'Swim Session' : 'Gym Session')}
                </strong>
                <span className="muted">
                  {s.origin === 'import' ? 'Imported' : s.finishedAt ? 'Finished' : 'In Progress'}
                  {s.srpe !== undefined && ` · sRPE ${s.srpe}`}
                  {!s.plannedSessionId && s.origin !== 'import' && ' · unplanned'}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
