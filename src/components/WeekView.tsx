import type { PlannedSession, SessionTemplate, WeekPlan } from '../db/types'
import { sessionsByDay } from '../lib/calendar'
import { dayShort, formatDayMonth, type IsoDate } from '../lib/dates'

interface Props {
  week: WeekPlan
  sessions: PlannedSession[]
  templates: Record<string, SessionTemplate>
  today: IsoDate
}

/** Mon–Sun list on the phone; 7-column grid on the laptop (CSS switches at 900 px). */
export function WeekView({ week, sessions, templates, today }: Props) {
  const days = sessionsByDay(week, sessions)

  return (
    <section aria-labelledby="week-heading">
      <h2 id="week-heading" className="section-title">
        Week plan
      </h2>
      <ol className="week-view">
        {Object.entries(days).map(([date, slots]) => {
          const planned = (['am', 'pm'] as const).flatMap((slot) => slots[slot] ?? [])
          return (
            <li key={date} className={`day${date === today ? ' day--today' : ''}`}>
              <div className="day__label">
                <span className="day__name">{dayShort(date)}</span>
                <span className="day__date">{formatDayMonth(date)}</span>
              </div>
              <div className="day__sessions">
                {planned.length === 0 && <span className="day__rest">Rest</span>}
                {planned.map((s) => {
                  const t = templates[s.templateId]
                  return (
                    <div
                      key={s.id}
                      className={`chip chip--${t?.kind ?? 'gym'} chip--${s.status}`}
                      title={`${s.slot.toUpperCase()} · ${t?.name} · ${s.status}`}
                    >
                      <span className="chip__slot">{s.slot.toUpperCase()}</span>
                      <span className="chip__name">{t?.name ?? 'Unknown'}</span>
                    </div>
                  )
                })}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
