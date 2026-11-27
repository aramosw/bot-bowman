import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../db/db'
import { ensureSession } from '../db/logging'
import type { Slot } from '../db/types'
import { appToday } from '../lib/clock'
import { dayShort, formatDayMonth } from '../lib/dates'
import { newId } from '../lib/exercises'
import { href, navigate } from '../routes'

const GYM_CODES = ['LA', 'UA', 'LB', 'UB']

/** Log a gym session that isn't on the plan (another day, an extra session, or a past one). */
export function NewLogScreen() {
  const [date, setDate] = useState(appToday())
  const [slot, setSlot] = useState<Slot>('am')
  const [templateId, setTemplateId] = useState('')
  const templates = useLiveQuery(() => db.sessionTemplates.where('code').anyOf(GYM_CODES).toArray(), [])
  const planned = useLiveQuery(
    () => db.plannedSessions.where('date').equals(date).toArray(),
    [date],
  )
  const recent = useLiveQuery(() => db.sessions.orderBy('date').reverse().limit(15).toArray(), [])
  if (!templates || !planned || !recent) return <p className="muted">Loading…</p>

  const sorted = [...templates].sort((a, b) => GYM_CODES.indexOf(a.code) - GYM_CODES.indexOf(b.code))
  const name = (id?: string) => templates.find((t) => t.id === id)?.name
  const plannedGym = planned.filter((p) => GYM_CODES.some((c) => p.templateId === `tpl-${c}`))

  async function start() {
    const sessionId = newId('s')
    await ensureSession({ sessionId, date, slot, templateId: templateId || undefined })
    navigate({ name: 'session', sessionId })
  }

  return (
    <section className="new-log">
      <a className="link-button" href={href({ name: 'home' })}>
        ‹ Week
      </a>
      <h1 className="screen-title">Log an unplanned session</h1>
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
        {plannedGym.length > 0 && (
          <p className="banner">
            Planned that day:{' '}
            {plannedGym.map((p, i) => (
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

      <h2 className="section-title">Recent sessions</h2>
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
                  {dayShort(s.date)} {formatDayMonth(s.date)} · {name(s.templateId) ?? 'Gym session'}
                </strong>
                <span className="muted">
                  {s.origin === 'import' ? 'Imported' : s.finishedAt ? 'Finished' : 'In progress'}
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
