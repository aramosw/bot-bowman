import type { PlannedSession, SessionTemplate } from '../db/types'
import { dayShort, formatDayMonth, type IsoDate } from '../lib/dates'
import { SessionCard } from './SessionCard'

interface Props {
  date: IsoDate
  sessions: PlannedSession[]
  templates: Record<string, SessionTemplate>
}

export function TodaySection({ date, sessions, templates }: Props) {
  const todays = sessions
    .filter((s) => s.date === date)
    .sort((a, b) => a.slot.localeCompare(b.slot))

  return (
    <section className="today" aria-labelledby="today-heading">
      <h2 id="today-heading" className="section-title">
        Today · {dayShort(date)} {formatDayMonth(date)}
      </h2>
      {todays.length === 0 ? (
        <p className="rest-card">Rest day</p>
      ) : (
        <div className="today__cards">
          {todays.map((s) => (
            <SessionCard key={s.id} session={s} template={templates[s.templateId]} />
          ))}
        </div>
      )}
    </section>
  )
}
